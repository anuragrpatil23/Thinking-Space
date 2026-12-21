import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm'
import duckdbWasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'
import duckdbWorkerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'
import { Table, Utf8, vectorFromArray } from 'apache-arrow'
import type { TabSqlConnectionBlock } from '@/services/lego_blocks/integrations/tabSqlEngineBlock'

// DuckDB in a worker of its own, for a tab's SQL box. Loaded only when a query
// first runs (useTabSqlBlock imports this file then), and only in the desktop
// build, so neither startup nor the phone app carries its 36 MB. The wasm and
// the worker are this app's own files; the window's CSP already allows
// 'wasm-unsafe-eval', and DuckDB is set to reach no file and no network.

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
      const vectors = Object.fromEntries(columns.map(column => [column.name, vectorFromArray(column.values, new Utf8())]))
      const table = columns.length ? new Table(vectors) : new Table({ empty: vectorFromArray(new Array<string | null>(rowCount).fill(null), new Utf8()) })
      await connection.insertArrowTable(table, { name, create: true })
    },
    async terminate() {
      await db.terminate().catch(() => undefined)
      worker.terminate()
    },
  }
}
