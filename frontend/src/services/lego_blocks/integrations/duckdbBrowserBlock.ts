import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm'
import duckdbWasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'
import duckdbWorkerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'
import { arrowTextTableBlock } from '@/services/lego_blocks/integrations/arrowTextTableBlock'
import type { TabSqlConnectionBlock } from '@/services/lego_blocks/integrations/tabSqlEngineBlock'

// DuckDB in a worker of its own, for a tab's SQL box. Loaded only when a query
// first runs (useTabSqlBlock imports this file then), and only in the desktop
// build, so neither startup nor the phone app carries its 36 MB. The wasm and
// the worker are this app's own files; the window's CSP already allows
// 'wasm-unsafe-eval' (never 'unsafe-eval': rows are staged without Arrow's
// builders, see arrowTextTableBlock), and DuckDB reaches no file and no network.

const rowsOf = (table: { toArray(): Array<{ toJSON(): Record<string, unknown> }> }) => table.toArray().map(row => row.toJSON())

export async function openDuckDbBrowserBlock(): Promise<TabSqlConnectionBlock> {
  const worker = new Worker(duckdbWorkerUrl)
  const db = new AsyncDuckDB(new VoidLogger(), worker)
  try {
    await db.instantiate(duckdbWasmUrl)
    await db.open({})
  } catch (error) {
    worker.terminate()
    throw error
  }
  const connection = await db.connect()
  return {
    async exec(sql) {
      return rowsOf(await connection.query(sql))
    },
    async queryPrepared(sql) {
      const statement = await connection.prepare(sql)
      try {
        return rowsOf(await statement.query())
      } finally {
        await statement.close()
      }
    },
    async loadStage(name, columns, rowCount) {
      await connection.insertArrowTable(arrowTextTableBlock(columns, rowCount), { name, create: true })
    },
    async terminate() {
      await db.terminate().catch(() => undefined)
      worker.terminate()
    },
  }
}
