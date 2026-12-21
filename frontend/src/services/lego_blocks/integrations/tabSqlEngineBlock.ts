import {
  checkReadOnlyTabSqlBlock,
  checkTabSqlNameBlock,
  quoteTabSqlNameBlock,
  tabSqlKindOfBlock,
  tabSqlProblemFromEngineBlock,
  tabSqlResultSelectBlock,
  tabSqlResultValueBlock,
  tabSqlTableLoadBlock,
  TabSqlProblemBlock,
  wrapTabSqlBlock,
  type TabSqlResultBlock,
  type TabSqlTableBlock,
  type TabSqlViewBlock,
} from '@/services/lego_blocks/units/tabSqlRulesBlock'

// A tab's SQL engine, kept while the tab is open: its tables are a cache of the
// tab's files, loaded on the first query and again only when a table's rows
// change; nothing is written anywhere. The engine itself (DuckDB in a worker,
// duckdbBrowserBlock.ts; DuckDB in Node for tests) comes through `open`.
// Rules: tabSqlRulesBlock.ts. Contract: docs/contracts/SECURITY.md, "A tab's SQL".

/** What the engine must do; DuckDB in a worker in the app, DuckDB in Node in tests. */
export interface TabSqlConnectionBlock {
  /** The engine's own statements (settings, loading, views). */
  exec(sql: string): Promise<Array<Record<string, unknown>>>
  /** One prepared statement: two statements cannot be prepared at once. */
  queryPrepared(sql: string): Promise<Array<Record<string, unknown>>>
  /** A table of text columns, to cast into the typed table. */
  loadStage(name: string, columns: Array<{ name: string; values: Array<string | null> }>, rowCount: number): Promise<void>
  /** Stops at once, whatever it is doing; the connection is not used again. */
  terminate(): Promise<void>
}

// No files, no network, no extensions, and no way to turn them back on.
const SETTINGS = [
  'SET autoinstall_known_extensions = false',
  'SET autoload_known_extensions = false',
  'SET enable_external_access = false',
  'SET lock_configuration = true',
]

const STAGE = '__tab_sql_stage'

export interface TabSqlEngineBlock {
  run(tables: readonly TabSqlTableBlock[], views: readonly TabSqlViewBlock[], sql: string, options?: { timeoutMs?: number; maxRows?: number }): Promise<TabSqlResultBlock>
  /** Stops a query that is running; the next one starts the engine again. */
  stop(): void
  /** Lets the engine go (the tab closed, or the window went to the background). */
  dispose(): void
}

export function createTabSqlEngineBlock(open: () => Promise<TabSqlConnectionBlock>): TabSqlEngineBlock {
  let connection: Promise<TabSqlConnectionBlock> | null = null
  let loaded = new Map<string, { rows: TabSqlTableBlock['rows']; shape: string }>()
  let viewsLoaded = ''
  let viewNames: string[] = []
  let cancel: ((problem: TabSqlProblemBlock) => void) | null = null
  let queue: Promise<unknown> = Promise.resolve()

  const reset = () => {
    const was = connection
    connection = null
    loaded = new Map()
    viewsLoaded = ''
    viewNames = []
    void was?.then(c => c.terminate()).catch(() => undefined)
  }

  const ready = () => (connection ??= open().then(async (c) => {
    for (const statement of SETTINGS) await c.exec(statement)
    return c
  }).catch((error: unknown) => { connection = null; throw error }))

  async function sync(c: TabSqlConnectionBlock, tables: readonly TabSqlTableBlock[], views: readonly TabSqlViewBlock[]) {
    const names = new Set<string>()
    let changed = false
    for (const table of tables) {
      const key = checkTabSqlNameBlock(table.name).toLowerCase()
      if (names.has(key)) throw new TabSqlProblemBlock(`Two tables are called ${table.name}.`)
      names.add(key)
      const shape = JSON.stringify(table.columns)
      const before = loaded.get(key)
      if (before && before.rows === table.rows && before.shape === shape) continue
      const load = tabSqlTableLoadBlock(table, STAGE)
      await c.loadStage(STAGE, load.columns, table.rows.length)
      await c.exec(load.create)
      await c.exec(`DROP TABLE IF EXISTS ${quoteTabSqlNameBlock(STAGE)}`)
      loaded.set(key, { rows: table.rows, shape })
      changed = true
    }
    for (const key of [...loaded.keys()]) {
      if (names.has(key)) continue
      await c.exec(`DROP TABLE IF EXISTS ${quoteTabSqlNameBlock(key)}`)
      loaded.delete(key)
      changed = true
    }
    const viewsKey = JSON.stringify(views)
    if (!changed && viewsKey === viewsLoaded) return
    for (const name of viewNames) await c.exec(`DROP VIEW IF EXISTS ${quoteTabSqlNameBlock(name)}`)
    viewNames = []
    for (const view of views) {
      checkTabSqlNameBlock(view.name, 'A saved query')
      if (names.has(view.name.toLowerCase())) throw new TabSqlProblemBlock(`A saved query and a table are both called ${view.name}.`)
      let body: string
      try {
        body = checkReadOnlyTabSqlBlock(view.sql)
        await c.exec(`CREATE OR REPLACE TEMP VIEW ${quoteTabSqlNameBlock(view.name)} AS ${wrapTabSqlBlock('*', body)}`)
        viewNames.push(view.name)
      } catch (error) {
        throw new TabSqlProblemBlock(`The saved query ${view.name} cannot run: ${tabSqlProblemFromEngineBlock(error).message}`)
      }
    }
    viewsLoaded = viewsKey
  }

  async function runNow(tables: readonly TabSqlTableBlock[], views: readonly TabSqlViewBlock[], sql: string, maxRows: number): Promise<TabSqlResultBlock> {
    const query = checkReadOnlyTabSqlBlock(sql)
    const c = await ready()
    try {
      await sync(c, tables, views)
    } catch (error) {
      throw tabSqlProblemFromEngineBlock(error)
    }
    const started = Date.now()
    try {
      const described = (await c.queryPrepared(`DESCRIBE ${wrapTabSqlBlock('*', query)}`))
        .map(row => ({ name: String(row.column_name), type: String(row.column_type) }))
      const rows = await c.queryPrepared(wrapTabSqlBlock(tabSqlResultSelectBlock(described), query, ` LIMIT ${maxRows + 1}`))
      const columns = described.map(({ name, type }) => ({ name, kind: tabSqlKindOfBlock(type) }))
      return {
        columns,
        rows: rows.slice(0, maxRows).map(row => Object.fromEntries(columns.map(({ name, kind }) => [name, tabSqlResultValueBlock(kind, row[name])]))),
        took: Date.now() - started,
        truncated: rows.length > maxRows,
      }
    } catch (error) {
      throw tabSqlProblemFromEngineBlock(error)
    }
  }

  return {
    run(tables, views, sql, options = {}) {
      const timeoutMs = options.timeoutMs ?? 10_000
      const maxRows = Math.max(1, Math.min(options.maxRows ?? 10_000, 100_000))
      const turn = queue.then(() => new Promise<TabSqlResultBlock>((resolve, reject) => {
        let settled = false
        const finish = (fn: () => void) => { if (!settled) { settled = true; clearTimeout(timer); cancel = null; fn() } }
        cancel = (problem) => finish(() => { reset(); reject(problem) })
        const timer = setTimeout(() => cancel?.(new TabSqlProblemBlock(`The query took longer than ${Math.round(timeoutMs / 1000)} s and was stopped.`)), timeoutMs)
        runNow(tables, views, sql, maxRows).then(result => finish(() => resolve(result)), error => finish(() => reject(error)))
      }))
      queue = turn.catch(() => undefined)
      return turn
    },
    stop() {
      cancel?.(new TabSqlProblemBlock('Stopped.'))
    },
    dispose() {
      cancel?.(new TabSqlProblemBlock('Stopped.'))
      reset()
    },
  }
}
