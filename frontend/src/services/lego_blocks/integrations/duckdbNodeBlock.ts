// DuckDB in Node (its blocking build), for tests only: the same engine, rules
// and staging as the app's window (duckdbBrowserBlock.ts), without a worker.
// Nothing the app loads may import this: it needs Node, and would put a second
// copy of DuckDB in the bundle. Tabs reach it through `@/components/kit/testing`.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { arrowTextTableBlock, type ArrowPartsBlock } from './arrowTextTableBlock'
import type { TabSqlConnectionBlock } from './tabSqlEngineBlock'

interface NodeRowsBlock { toArray(): Array<{ toJSON(): Record<string, unknown> }> }
interface NodeConnectionBlock {
  query(sql: string): NodeRowsBlock
  prepare(sql: string): { query(): NodeRowsBlock; close(): void }
  insertArrowTable(table: ReturnType<typeof arrowTextTableBlock>, options: { name: string; create?: boolean }): void
}
interface NodeDuckDbBlock {
  createDuckDB(bundles: object, logger: object, runtime: object): Promise<{ instantiate(): Promise<unknown>; open(config: object): void; connect(): NodeConnectionBlock }>
  VoidLogger: new () => object
  NODE_RUNTIME: object
}

const rowsOf = (table: NodeRowsBlock) => table.toArray().map(row => row.toJSON())

export async function openDuckDbNodeBlock(): Promise<TabSqlConnectionBlock> {
  const require = createRequire(import.meta.url)
  const entry = require.resolve('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const duck = require(entry) as NodeDuckDbBlock
  // DuckDB's own copy of Arrow (its CommonJS build): it does not recognise a table made by another copy.
  const arrow = createRequire(entry)('apache-arrow') as ArrowPartsBlock
  const dist = dirname(entry)
  const db = await duck.createDuckDB({
    mvp: { mainModule: join(dist, 'duckdb-mvp.wasm'), mainWorker: join(dist, 'duckdb-node-mvp.worker.cjs') },
    eh: { mainModule: join(dist, 'duckdb-eh.wasm'), mainWorker: join(dist, 'duckdb-node-eh.worker.cjs') },
  }, new duck.VoidLogger(), duck.NODE_RUNTIME)
  await db.instantiate()
  db.open({})
  const connection = db.connect()
  return {
    exec: async sql => rowsOf(connection.query(sql)),
    queryPrepared: async (sql) => { const statement = connection.prepare(sql); try { return rowsOf(statement.query()) } finally { statement.close() } },
    loadStage: async (name, columns, rowCount) => { connection.insertArrowTable(arrowTextTableBlock(columns, rowCount, arrow), { name, create: true }) },
    terminate: async () => {},
  }
}
