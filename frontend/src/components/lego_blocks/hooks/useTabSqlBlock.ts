import { useCallback, useEffect, useRef, useState } from 'react'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { createTabSqlEngineBlock, type TabSqlEngineBlock } from '@/services/lego_blocks/integrations/tabSqlEngineBlock'
import { TabSqlProblemBlock, type TabSqlResultBlock, type TabSqlTableBlock, type TabSqlViewBlock } from '@/services/lego_blocks/units/tabSqlRulesBlock'

export interface UseTabSqlBlock {
  /** False on the phone and in a browser: the engine ships in the desktop app only. */
  available: boolean
  /** Runs one query that reads. Resolves to the answer, or null (then `problem` says why). */
  run: (sql: string, options?: { timeoutMs?: number; maxRows?: number }) => Promise<TabSqlResultBlock | null>
  /** Stops the query running now. */
  stop: () => void
  busy: boolean
  result: TabSqlResultBlock | null
  problem: TabSqlProblemBlock | null
}

/** The engine ships in the desktop build; the dev server has it too, to try a page in the browser. */
const engineShips = (): boolean => Boolean(import.meta.env.DEV || import.meta.env.VITE_TAB_SQL)

async function openEngine() {
  if (import.meta.env.DEV || import.meta.env.VITE_TAB_SQL) {
    const { openDuckDbBrowserBlock } = await import('@/services/lego_blocks/integrations/duckdbBrowserBlock')
    return openDuckDbBrowserBlock()
  }
  throw new TabSqlProblemBlock('SQL runs in the desktop app only.')
}

/**
 * SQL over a tab's own tables, for a query page: `useTabSqlBlock(tables, views)`.
 * The tables are a cache of what the tab read from its files, loaded into an
 * engine (DuckDB) on the first query and again only when a table's `rows`
 * change; nothing is written anywhere. Only queries that read run, one at a
 * time, stopped after 10 s. `decimal` columns are exact (an answer gives them as
 * text, "1234.50"); `date` columns are days ("YYYY-MM-DD"). `views` are saved
 * queries other queries use by name. The engine is let go when the page closes
 * or the window goes to the background. Desktop app only.
 */
export function useTabSqlBlock(tables: readonly TabSqlTableBlock[], views: readonly TabSqlViewBlock[] = []): UseTabSqlBlock {
  const available = engineShips() && (isElectron() || Boolean(import.meta.env.DEV))
  const engineRef = useRef<TabSqlEngineBlock | null>(null)
  const latest = useRef({ tables, views })
  latest.current = { tables, views }
  const [state, setState] = useState<{ busy: boolean; result: TabSqlResultBlock | null; problem: TabSqlProblemBlock | null }>({ busy: false, result: null, problem: null })

  useEffect(() => {
    const letGo = () => { engineRef.current?.dispose(); engineRef.current = null }
    const onVisibility = () => { if (document.visibilityState === 'hidden') letGo() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { document.removeEventListener('visibilitychange', onVisibility); letGo() }
  }, [])

  const run = useCallback(async (sql: string, options?: { timeoutMs?: number; maxRows?: number }) => {
    if (!available) {
      setState({ busy: false, result: null, problem: new TabSqlProblemBlock('SQL runs in the desktop app only.') })
      return null
    }
    engineRef.current ??= createTabSqlEngineBlock(openEngine)
    setState(before => ({ ...before, busy: true, problem: null }))
    try {
      const result = await engineRef.current.run(latest.current.tables, latest.current.views, sql, options)
      setState({ busy: false, result, problem: null })
      return result
    } catch (error) {
      const problem = error instanceof TabSqlProblemBlock ? error : new TabSqlProblemBlock(error instanceof Error ? error.message : String(error))
      setState(before => ({ ...before, busy: false, problem }))
      return null
    }
  }, [available])

  const stop = useCallback(() => engineRef.current?.stop(), [])

  return { available, run, stop, ...state }
}
