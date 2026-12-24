import { formatTabMonthBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// Which columns a table can be divided by, and the divisions themselves. A
// choice is written as one word, kept with the table's layout: a column's key,
// or for a day `key:year` and `key:month`; '' is no groups. Pure, so the table
// and its tests share it (useTableGroupsBlock).

/** More kinds than this are no groups but a list. */
const MOST_GROUPS = 30
/** So many rows are looked at to say whether a column has few values. */
const LOOKED_AT = 2_000
const DAY = /^\d{4}-\d{2}/

export interface TableGroupColumnBlock<T> {
  key: string
  name: string
  /** The value it filters by, which it is divided by too. */
  valueOf: (row: T) => string | readonly string[] | null | undefined
  /** How a value reads. */
  say: (value: string) => string
}

export interface TableGroupChoiceBlock { choice: string; name: string }

const read = <T,>(column: TableGroupColumnBlock<T>, row: T): string => String(column.valueOf(row) ?? '').trim()

/** What the rows can be divided by: columns with a few values that repeat, and days by year and by month. */
export function tableGroupChoicesBlock<T>(rows: readonly T[], columns: ReadonlyArray<TableGroupColumnBlock<T>>): TableGroupChoiceBlock[] {
  const some = Math.min(rows.length, LOOKED_AT)
  return columns.flatMap((column): TableGroupChoiceBlock[] => {
    const values = new Set<string>()
    let isDay = true
    let filled = 0
    for (let at = 0; at < some; at += 1) {
      // Under several at once, a row has no one place.
      if (Array.isArray(column.valueOf(rows[at]))) return []
      const value = read(column, rows[at])
      if (value !== '') { filled += 1; isDay = isDay && DAY.test(value) }
      values.add(value)
      if (!isDay && values.size > MOST_GROUPS) return []
    }
    if (filled === 0) return []
    if (isDay) return [{ choice: `${column.key}:year`, name: `${column.name} (year)` }, { choice: `${column.key}:month`, name: `${column.name} (month)` }]
    return values.size > 1 && values.size < some ? [{ choice: column.key, name: column.name }] : []
  })
}

export interface TableGroupingBlock<T> {
  /** The column's key, for a sort by it. */
  key: string
  groupOf: (row: T) => string
  /** The groups there are, days from the newest, words from A, (Blanks) last. */
  groupsOf: (rows: readonly T[]) => Array<{ id: string; label: string; rows: T[] }>
}

/** The rows divided by one choice; `null` when its column is not there (any more). */
export function tableGroupingBlock<T>(choice: string, columns: ReadonlyArray<TableGroupColumnBlock<T>>): TableGroupingBlock<T> | null {
  const [, key, part] = /^(.*?)(?::(year|month))?$/s.exec(choice)!
  // A key may itself end in ":year".
  const whole = columns.find(entry => entry.key === choice)
  const column = whole ?? columns.find(entry => entry.key === key)
  if (!column) return null
  const length = whole || !part ? 0 : part === 'year' ? 4 : 7
  const valueOf = (row: T) => (length ? read(column, row).slice(0, length) : read(column, row))
  // With the choice in it, so that what is folded in one division is not in another.
  const idOf = (value: string) => `${choice}=${value}`
  const say = (value: string) => (value === '' ? '(Blanks)' : length === 7 ? formatTabMonthBlock(`${value}-01`) : length === 4 ? value : column.say(value))
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return {
    key: column.key,
    groupOf: row => idOf(valueOf(row)),
    groupsOf: (rows) => {
      const members = new Map<string, T[]>()
      for (const row of rows) {
        const value = valueOf(row)
        const list = members.get(value)
        if (list) list.push(row)
        else members.set(value, [row])
      }
      return [...members]
        .map(([value, own]) => ({ value, id: idOf(value), label: say(value), rows: own }))
        .sort((a, b) => (a.value === '' ? 1 : b.value === '' ? -1 : length ? b.value.localeCompare(a.value) : order.compare(a.label, b.label)))
    },
  }
}
