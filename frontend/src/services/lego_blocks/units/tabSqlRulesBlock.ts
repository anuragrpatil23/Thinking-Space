// The rules of a tab's SQL box (useTabSqlBlock), apart from the engine so they
// can be tested alone. The engine (DuckDB, in a worker) only ever sees:
//   - tables the tab hands over, rebuilt from its files: a cache, never the truth;
//   - one query at a time, run as a subquery: `SELECT … FROM (\n<sql>\n) AS q`.
//     A subquery can only read, so DELETE, INSERT, CREATE, ATTACH, COPY, PRAGMA,
//     SET or a CTE that changes data fail in DuckDB's own parser. Before that,
//     this file refuses a `;` and unbalanced brackets outside strings and
//     comments, so nothing can close the subquery and start a second statement;
//     and the engine prepares the query, which DuckDB refuses for two statements.
// Money: a `decimal` column is DECIMAL(18, scale), exact; answers give a decimal
// as a string ("1234.50"), never a float. A `date` column is a DATE; answers
// give "YYYY-MM-DD".

export type TabSqlColumnTypeBlock = 'text' | 'number' | 'decimal' | 'date' | 'boolean'

export interface TabSqlColumnBlock {
  name: string
  type: TabSqlColumnTypeBlock
  /** Digits after the point, for `decimal` (2 unless told). */
  scale?: number
}

export interface TabSqlTableBlock {
  /** How queries name it: letters, digits and `_`, starting with a letter. */
  name: string
  columns: TabSqlColumnBlock[]
  /** Rows by column name. A table is loaded again when this array changes. */
  rows: ReadonlyArray<Record<string, unknown>>
}

/** A saved query others can use by name: `SELECT … FROM dividends_fy26`. */
export interface TabSqlViewBlock {
  name: string
  sql: string
}

export type TabSqlValueBlock = string | number | boolean | null
export type TabSqlKindBlock = 'text' | 'number' | 'decimal' | 'date' | 'boolean'

export interface TabSqlResultBlock {
  columns: Array<{ name: string; kind: TabSqlKindBlock }>
  /** By column name. A decimal is a string ("1234.50"), a date "YYYY-MM-DD". */
  rows: Array<Record<string, TabSqlValueBlock>>
  /** Milliseconds the query took. */
  took: number
  /** More rows matched than the answer carries (`maxRows`). */
  truncated: boolean
}

/** What a query got wrong, in plain words, with where (1-based, in the text typed). */
export class TabSqlProblemBlock extends Error {
  constructor(message: string, readonly line: number | null = null, readonly column: number | null = null) {
    super(message)
    this.name = 'TabSqlProblemBlock'
  }
}

const NAME = /^[A-Za-z][A-Za-z0-9_]{0,62}$/

export function checkTabSqlNameBlock(name: string, what = 'A table'): string {
  if (!NAME.test(name)) throw new TabSqlProblemBlock(`${what} name "${name}" must be letters, digits and _, starting with a letter.`)
  return name
}

export const quoteTabSqlNameBlock = (name: string): string => `"${name.replace(/"/g, '""')}"`

const placeOf = (sql: string, index: number) => {
  const before = sql.slice(0, index).split('\n')
  return { line: before.length, column: before[before.length - 1].length + 1 }
}

/**
 * The query as it will run, or why it cannot: one query that only reads. Removes a
 * last `;`. Refuses a `;` anywhere else and brackets that do not pair, outside
 * strings, quoted names and comments.
 */
export function checkReadOnlyTabSqlBlock(sql: string): string {
  let text = sql.trim()
  if (!text) throw new TabSqlProblemBlock('Type a query, such as SELECT * FROM notes.')
  let depth = 0
  let lastSemicolon = -1
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]
    if (char === "'" && /[Ee]/.test(text[i - 1] ?? '') && !/[A-Za-z0-9_]/.test(text[i - 2] ?? '')) {
      // E'…' reads \' as a quote, so where it ends is not where it seems to.
      throw new TabSqlProblemBlock("E'…' texts are not used here; write a quote inside a text as ''.", placeOf(text, i).line, placeOf(text, i).column)
    }
    if (char === "'" || char === '"') {
      const end = text.indexOf(char, i + 1)
      if (end < 0) throw new TabSqlProblemBlock(char === "'" ? 'A text in quotes is not closed.' : 'A quoted name is not closed.', placeOf(text, i).line, placeOf(text, i).column)
      i = end
      continue
    }
    if (char === '-' && next === '-') {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end
      continue
    }
    if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end < 0) throw new TabSqlProblemBlock('A comment is not closed.', placeOf(text, i).line, placeOf(text, i).column)
      i = end + 1
      continue
    }
    if (char === '$') throw new TabSqlProblemBlock('$ is not used in these queries.', placeOf(text, i).line, placeOf(text, i).column)
    if (char === '(') depth += 1
    if (char === ')') {
      depth -= 1
      if (depth < 0) throw new TabSqlProblemBlock('A ) has no ( before it.', placeOf(text, i).line, placeOf(text, i).column)
    }
    if (char === ';') {
      if (lastSemicolon >= 0) throw new TabSqlProblemBlock('Only one query at a time.', placeOf(text, i).line, placeOf(text, i).column)
      lastSemicolon = i
    }
  }
  if (depth > 0) throw new TabSqlProblemBlock('A ( is not closed.')
  if (lastSemicolon >= 0) {
    if (text.slice(lastSemicolon + 1).replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim()) throw new TabSqlProblemBlock('Only one query at a time.', placeOf(text, lastSemicolon).line, placeOf(text, lastSemicolon).column)
    text = text.slice(0, lastSemicolon)
  }
  const first = text.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*/, '').split(/[\s(]/)[0].toUpperCase()
  if (!['SELECT', 'WITH', 'VALUES', 'FROM', 'TABLE', ''].includes(first)) {
    throw new TabSqlProblemBlock(`Only queries that read are run here: ${first} changes things or is not a query. Start with SELECT, WITH or FROM.`, 1, 1)
  }
  return text
}

/** The first lines of the wrapper put round a query; problems are moved back by this many. */
export const TAB_SQL_WRAPPER_LINES_BLOCK = 1

/** The query as the engine runs it: a subquery, on lines of its own so a trailing `--` comment cannot reach the end. */
export const wrapTabSqlBlock = (select: string, query: string, tail = ''): string => `SELECT ${select} FROM (\n${query}\n) AS q${tail}`

/** DuckDB's message, with its "LINE n:" moved back to the text the person typed. */
export function tabSqlProblemFromEngineBlock(error: unknown): TabSqlProblemBlock {
  if (error instanceof TabSqlProblemBlock) return error
  const message = error instanceof Error ? error.message : String(error)
  const lines = message.split('\n')
  const head = lines[0].replace(/^[A-Za-z ]*Error: /, '').trim()
  const at = message.match(/LINE (\d+):/)
  let line: number | null = null
  let column: number | null = null
  if (at) {
    line = Math.max(1, Number(at[1]) - TAB_SQL_WRAPPER_LINES_BLOCK)
    const index = lines.findIndex(text => text.startsWith(`LINE ${at[1]}:`))
    const caret = lines[index + 1]?.indexOf('^') ?? -1
    if (caret >= 0) column = Math.max(1, caret - `LINE ${at[1]}: `.length + 1)
  }
  return new TabSqlProblemBlock(head || 'The query could not run.', line, column)
}

// ── loading a table ──

const SQL_TYPE: Record<TabSqlColumnTypeBlock, (column: TabSqlColumnBlock) => string> = {
  text: () => 'VARCHAR',
  number: () => 'DOUBLE',
  decimal: column => `DECIMAL(18,${Math.max(0, Math.min(8, column.scale ?? 2))})`,
  date: () => 'DATE',
  boolean: () => 'BOOLEAN',
}

/** One cell as text for the loading stage; the engine casts it to its type. */
export function tabSqlStageValueBlock(type: TabSqlColumnTypeBlock, value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (type === 'boolean') return value === true || value === 'true' || value === 1 ? 'true' : value === false || value === 'false' || value === 0 ? 'false' : null
  if (type === 'number' || type === 'decimal') {
    const number = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
    // String(0.1 + 0.2) is "0.30000000000000004": the cast to DECIMAL rounds it to the scale.
    return Number.isFinite(number) ? (type === 'decimal' && typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim()) ? value.trim() : String(number)) : null
  }
  if (type === 'date') {
    const day = String(value).slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
  }
  return String(value)
}

/** The stage's columns as text, and the statement that makes the typed table from it. */
export function tabSqlTableLoadBlock(table: TabSqlTableBlock, stage: string): { columns: Array<{ name: string; values: Array<string | null> }>; create: string } {
  checkTabSqlNameBlock(table.name)
  const seen = new Set<string>()
  for (const column of table.columns) {
    if (!column.name || column.name.length > 120) throw new TabSqlProblemBlock(`A column of ${table.name} has no name, or too long a one.`)
    if (seen.has(column.name.toLowerCase())) throw new TabSqlProblemBlock(`${table.name} has the column "${column.name}" twice.`)
    seen.add(column.name.toLowerCase())
  }
  const columns = table.columns.map(column => ({ name: column.name, values: table.rows.map(row => tabSqlStageValueBlock(column.type, row[column.name])) }))
  const select = table.columns.map(column => `TRY_CAST(${quoteTabSqlNameBlock(column.name)} AS ${SQL_TYPE[column.type](column)}) AS ${quoteTabSqlNameBlock(column.name)}`).join(', ')
  return { columns, create: `CREATE OR REPLACE TABLE ${quoteTabSqlNameBlock(table.name)} AS SELECT ${select || '1 AS empty'} FROM ${quoteTabSqlNameBlock(stage)}` }
}

// ── reading an answer ──

/** The kind of a result column, from DuckDB's type name. */
export function tabSqlKindOfBlock(type: string): TabSqlKindBlock {
  const t = type.toUpperCase()
  if (t.startsWith('DECIMAL')) return 'decimal'
  if (t === 'DATE') return 'date'
  if (t === 'BOOLEAN') return 'boolean'
  if (/^(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT|UTINYINT|USMALLINT|UINTEGER|UBIGINT|UHUGEINT|FLOAT|DOUBLE|REAL)$/.test(t)) return 'number'
  return 'text'
}

/** What the wrapper selects for each column: everything but plain numbers and booleans as text, so nothing is rounded on the way out. */
export function tabSqlResultSelectBlock(described: Array<{ name: string; type: string }>): string {
  if (!described.length) return '*'
  return described.map(({ name, type }) => {
    const kind = tabSqlKindOfBlock(type)
    const quoted = `q.${quoteTabSqlNameBlock(name)}`
    const plain = kind === 'boolean' || /^(TINYINT|SMALLINT|INTEGER|FLOAT|DOUBLE|REAL|UTINYINT|USMALLINT)$/i.test(type)
    return `${plain ? quoted : `CAST(${quoted} AS VARCHAR)`} AS ${quoteTabSqlNameBlock(name)}`
  }).join(', ')
}

/** A value as the answer carries it: a big whole number stays text when a JavaScript number would round it. */
export function tabSqlResultValueBlock(kind: TabSqlKindBlock, raw: unknown): TabSqlValueBlock {
  if (raw === null || raw === undefined) return null
  if (kind === 'number') {
    if (typeof raw === 'number') return raw
    const number = Number(raw)
    return Number.isSafeInteger(number) || (Number.isFinite(number) && !/^-?\d+$/.test(String(raw))) ? number : String(raw)
  }
  if (kind === 'boolean') return Boolean(raw)
  return typeof raw === 'string' ? raw : String(raw)
}
