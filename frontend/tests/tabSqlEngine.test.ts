import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { arrowTextTableBlock } from '@/services/lego_blocks/integrations/arrowTextTableBlock'
import { createTabSqlEngineBlock, type TabSqlConnectionBlock } from '@/services/lego_blocks/integrations/tabSqlEngineBlock'
import { checkReadOnlyTabSqlBlock, TabSqlProblemBlock, type TabSqlTableBlock } from '@/services/lego_blocks/units/tabSqlRulesBlock'

// The real engine, DuckDB, in Node (its blocking build), over made-up tables: nothing of anyone's.
const require = createRequire(import.meta.url)
const dist = dirname(require.resolve('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs'))
const duck = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs') as {
  createDuckDB: (bundles: object, logger: object, runtime: object) => Promise<{ instantiate(): Promise<void>; open(config: object): void; connect(): NodeConnection }>
  VoidLogger: new () => object
  NODE_RUNTIME: object
}
// DuckDB's own copy of Arrow (its CommonJS build): a Table from another copy is
// not recognised, so the app's staging block is given that copy here.
vi.mock('apache-arrow', async () => (await import('node:module')).createRequire(import.meta.url)('apache-arrow'))
type Table = import('apache-arrow').Table
interface NodeConnection {
  query(sql: string): { toArray(): Array<{ toJSON(): Record<string, unknown> }> }
  prepare(sql: string): { query(): { toArray(): Array<{ toJSON(): Record<string, unknown> }> }; close(): void }
  insertArrowTable(table: Table, options: { name: string; create?: boolean }): void
}
const rows = (table: { toArray(): Array<{ toJSON(): Record<string, unknown> }> }) => table.toArray().map(row => row.toJSON())
let opened = 0
let terminated = 0
const openNode = async (): Promise<TabSqlConnectionBlock> => {
  opened += 1
  const db = await duck.createDuckDB({
    mvp: { mainModule: join(dist, 'duckdb-mvp.wasm'), mainWorker: join(dist, 'duckdb-node-mvp.worker.cjs') },
    eh: { mainModule: join(dist, 'duckdb-eh.wasm'), mainWorker: join(dist, 'duckdb-node-eh.worker.cjs') },
  }, new duck.VoidLogger(), duck.NODE_RUNTIME)
  await db.instantiate()
  db.open({})
  const c = db.connect()
  return {
    exec: async sql => rows(c.query(sql)),
    queryPrepared: async (sql) => { const statement = c.prepare(sql); try { return rows(statement.query()) } finally { statement.close() } },
    loadStage: async (name, columns, rowCount) => { c.insertArrowTable(arrowTextTableBlock(columns, rowCount), { name, create: true }) },
    terminate: async () => { terminated += 1 },
  }
}

const NOTES: TabSqlTableBlock = {
  name: 'notes',
  columns: [{ name: 'id', type: 'text' }, { name: 'broker', type: 'text' }, { name: 'day', type: 'date' }, { name: 'debit', type: 'decimal' }, { name: 'units', type: 'number' }, { name: 'booked', type: 'boolean' }],
  rows: [
    { id: 'n1', broker: 'B1', day: '2026-04-02', debit: 0.1, units: 10, booked: true },
    { id: 'n2', broker: 'B1', day: '2026-04-03', debit: 0.2, units: 5, booked: false },
    { id: 'n3', broker: 'B2', day: '2026-05-01', debit: '1234567.89', units: null, booked: true },
    { id: 'n4', broker: 'B3', day: '', debit: null, units: 1, booked: null },
  ],
}
const BROKERS: TabSqlTableBlock = { name: 'brokers', columns: [{ name: 'code', type: 'text' }, { name: 'name', type: 'text' }], rows: [{ code: 'B1', name: 'Alpha' }, { code: 'B2', name: 'Beta' }] }

const engine = createTabSqlEngineBlock(openNode)
afterAll(() => engine.dispose())

describe('a tab\'s SQL, on DuckDB', () => {
  it('joins and groups, with exact money (0.1 + 0.2 = 0.30) and days as days', async () => {
    const result = await engine.run([NOTES, BROKERS], [], `
      SELECT b.name, SUM(n.debit) AS debit, COUNT(*) AS notes, MIN(n.day) AS first
      FROM notes n JOIN brokers b ON b.code = n.broker
      GROUP BY b.name ORDER BY b.name;`)
    expect(result.columns).toEqual([{ name: 'name', kind: 'text' }, { name: 'debit', kind: 'decimal' }, { name: 'notes', kind: 'number' }, { name: 'first', kind: 'date' }])
    expect(result.rows).toEqual([
      { name: 'Alpha', debit: '0.30', notes: 2, first: '2026-04-02' },
      { name: 'Beta', debit: '1234567.89', notes: 1, first: '2026-05-01' },
    ])
    expect(result.truncated).toBe(false)
  })

  it('keeps blanks as null, numbers as numbers, booleans as booleans, and window functions work', async () => {
    const result = await engine.run([NOTES, BROKERS], [], 'SELECT id, units, booked, day, ROW_NUMBER() OVER (ORDER BY id DESC) AS r FROM notes ORDER BY id')
    expect(result.rows[3]).toEqual({ id: 'n4', units: 1, booked: null, day: null, r: 1 })
    expect(result.rows[0]).toMatchObject({ units: 10, booked: true })
  })

  it('loads a table again only when its rows change, and saved queries are used by name', async () => {
    const before = opened
    const views = [{ name: 'alpha_notes', sql: "SELECT * FROM notes WHERE broker = 'B1'" }]
    expect((await engine.run([NOTES, BROKERS], views, 'SELECT COUNT(*) AS n FROM alpha_notes')).rows).toEqual([{ n: 2 }])
    const more = { ...NOTES, rows: [...NOTES.rows, { id: 'n5', broker: 'B1', day: '2026-06-01', debit: 1, units: 1, booked: true }] }
    expect((await engine.run([more, BROKERS], views, 'SELECT COUNT(*) AS n FROM alpha_notes')).rows).toEqual([{ n: 3 }])
    expect(opened).toBe(before)
  })

  it('refuses anything that is not one query that reads, before or in the engine', async () => {
    for (const sql of [
      'DELETE FROM notes',
      'INSERT INTO notes VALUES (1)',
      "COPY notes TO 'x.csv'",
      "ATTACH 'x.db'",
      'PRAGMA version',
      'SET lock_configuration = false',
      'CREATE TABLE x AS SELECT 1',
      'SELECT 1; DELETE FROM notes',
      'SELECT 1) AS q; DELETE FROM notes; SELECT (1',
      'WITH d AS (DELETE FROM notes RETURNING *) SELECT * FROM d',
      "SELECT * FROM query('DELETE FROM notes')",
      "SELECT E'\\'' ; DELETE FROM notes",
      'SELECT $$x$$',
    ]) await expect(engine.run([NOTES, BROKERS], [], sql), sql).rejects.toBeInstanceOf(TabSqlProblemBlock)
    expect((await engine.run([NOTES, BROKERS], [], 'SELECT COUNT(*) AS n FROM notes')).rows).toEqual([{ n: 4 }])
  })

  it('reaches no file', async () => {
    await expect(engine.run([NOTES], [], "SELECT * FROM read_csv('/etc/hosts')")).rejects.toThrow(/file system operations are disabled|Permission/)
    await expect(engine.run([NOTES], [], "SELECT * FROM glob('*')")).rejects.toThrow()
  })

  it('says what is wrong and where, in the text typed', async () => {
    const problem = await engine.run([NOTES], [], 'SELECT id,\n  nonsense_column\nFROM notes').then(() => null, (error: unknown) => error as TabSqlProblemBlock)
    expect(problem?.message).toMatch(/nonsense_column/)
    expect(problem?.line).toBe(2)
  })

  it('stages rows where code built from text is refused, as the desktop window\'s CSP refuses it', async () => {
    const big: TabSqlTableBlock = {
      name: 'big',
      columns: [{ name: 'k', type: 'text' }, { name: 'amount', type: 'decimal' }],
      rows: Array.from({ length: 20000 }, (_, index) => ({ k: index % 3 === 0 ? '' : index % 3 === 1 ? `räksmörgås ₹${index}` : null, amount: index % 5 ? (index / 100).toFixed(2) : null })),
    }
    const real = { Function: globalThis.Function, eval: globalThis.eval }
    const refused = function refused() { throw new EvalError('refused by CSP') }
    Object.assign(globalThis, { Function: refused, eval: refused })
    try {
      // Arrow's own builder (the cause in the installed app) is refused here too.
      const arrow = require('apache-arrow') as typeof import('apache-arrow')
      expect(() => arrow.vectorFromArray(['a', null], new arrow.Utf8())).toThrow('refused by CSP')
      const result = await engine.run([big], [], `SELECT count(*) AS n, count(k) AS with_k, count(*) FILTER (WHERE k = '') AS blank_k, count(amount) AS with_amount, max(k) AS top FROM big`)
      // A blank cell is NULL by the engine's rule, before staging.
      expect(result.rows).toEqual([{ n: 20000, with_k: 6667, blank_k: 0, with_amount: 16000, top: 'räksmörgås ₹9997' }])
      const table = arrowTextTableBlock([{ name: 'v', values: ['', null, 'ä€', 'x'] }], 4)
      expect(table.getChild('v')?.toArray()).toEqual(['', null, 'ä€', 'x'])
      expect(arrowTextTableBlock([], 3).numRows).toBe(3)
    } finally {
      Object.assign(globalThis, real)
    }
  })
  it('caps the rows it gives, and says so', async () => {
    const result = await engine.run([NOTES], [], 'SELECT * FROM range(50) t', { maxRows: 10 })
    expect(result.rows).toHaveLength(10)
    expect(result.truncated).toBe(true)
  })
})

describe('a tab\'s SQL: stopping', () => {
  it('stops a query over its time limit, says so, and starts afresh next time', async () => {
    let calls = 0
    const slow = createTabSqlEngineBlock(async () => ({
      exec: async () => [],
      queryPrepared: () => { calls += 1; return calls === 1 ? new Promise(() => undefined) : Promise.resolve([{ column_name: 'n', column_type: 'INTEGER' }]) },
      loadStage: async () => undefined,
      terminate: async () => { terminated += 1 },
    }))
    const before = terminated
    await expect(slow.run([], [], 'SELECT 1 AS n', { timeoutMs: 30 })).rejects.toThrow('took longer than 0 s and was stopped')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(terminated).toBe(before + 1)
  })

  it('checks the text alone too', () => {
    expect(checkReadOnlyTabSqlBlock('  select 1 ; -- done ')).toBe('select 1 ')
    expect(checkReadOnlyTabSqlBlock("SELECT 'a;b', \"we;ird\" FROM t -- ; ok")).toContain('a;b')
    expect(() => checkReadOnlyTabSqlBlock('SELECT (1')).toThrow('not closed')
    expect(() => checkReadOnlyTabSqlBlock('UPDATE t SET a = 1')).toThrow('UPDATE')
  })
})
