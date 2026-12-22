// What a personal tab's tests/ files may use beyond the kit. It runs in Node
// only, so a tab's own code may not import it (`npm run tabs:check` refuses) and
// it is never part of the app. Described in docs/personal-tabs/TESTS.md.
import { openDuckDbNodeBlock } from '@/services/lego_blocks/integrations/duckdbNodeBlock'
import { createTabSqlEngineBlock, type TabSqlEngineBlock } from '@/services/lego_blocks/integrations/tabSqlEngineBlock'
import type { TabSqlResultBlock, TabSqlTableBlock, TabSqlViewBlock } from '@/services/lego_blocks/units/tabSqlRulesBlock'

let engine: TabSqlEngineBlock | null = null

/**
 * Runs one query as `useTabSqlBlock` does in the app: the same rules, the same
 * DuckDB, the same answer. A query the app would refuse rejects with a
 * `TabSqlProblemBlock`. One engine serves a test file; tables load again only when
 * their `rows` array changes.
 */
export function runTabSqlForTestBlock(tables: readonly TabSqlTableBlock[], views: readonly TabSqlViewBlock[], sql: string): Promise<TabSqlResultBlock> {
  engine ??= createTabSqlEngineBlock(openDuckDbNodeBlock)
  return engine.run(tables, views, sql)
}
