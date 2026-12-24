import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { orderTableRowsBlock, sortTableRowsBlock, tableSortKeysBlock, type TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { filterTableRowsBlock, isTableFilterAllBlock, rangeTableRowsBlock, type TableFilterColumnBlock, type TableFiltersBlock, type TableRangesBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { tableSightBlock, tableTreeBlock } from '@/services/lego_blocks/units/tableTreeBlock'
import { tableColumnReadBlock, type TableColumnReadBlock, type TableValueColumnBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What a column sorts by: its `sortValue`, else the value it stores. `null` for one that is not sorted. */
function sortReadOf<T>(columns: ReadonlyArray<TableValueColumnBlock<T>>, key: string): ((row: T) => unknown) | null {
  const column = columns.find(entry => entry.key === key)
  if (!column || column.sortValue === false) return null
  return column.sortValue || column.value || (row => (row as Record<string, unknown>)[key])
}

/** The same rows in the same order: the list from before is kept, so what hangs on it is not done again. */
function useSameRows<T>(rows: T[]): T[] {
  const kept = useRef(rows)
  if (kept.current !== rows && (kept.current.length !== rows.length || rows.some((row, at) => row !== kept.current[at]))) kept.current = rows
  return kept.current
}

/** Up to this many cells, Find answers at once; more are gone through in turns. */
const FIND_AT_ONCE = 20_000

/**
 * The rows with the words in them. A long table is searched a few milliseconds
 * at a time: the rows from before stay until the new ones are known, so typing
 * never waits.
 */
function useFoundRows<T>(rows: T[], reads: ReadonlyArray<TableColumnReadBlock<T>>, words: string): T[] {
  const find = words.trim().toLowerCase()
  const said = useRef<{ rows: T[]; reads: unknown; texts: string[] }>({ rows, reads, texts: [] })
  const textOf = useCallback((at: number) => {
    if (said.current.rows !== rows || said.current.reads !== reads) said.current = { rows, reads, texts: [] }
    const { texts } = said.current
    return texts[at] ??= reads.map((read) => {
      const value = read.stored?.(rows[at]) ?? null
      if (value === null) return ''
      const seen = read.say(value)
      return seen === String(value) ? seen : `${seen}\n${value}`
    }).join('\n').toLowerCase()
  }, [rows, reads])
  const isShort = rows.length * reads.length <= FIND_AT_ONCE
  const atOnce = useMemo(() => (find && isShort ? rows.filter((_, at) => textOf(at).includes(find)) : null), [rows, find, isShort, textOf])
  const [later, setLater] = useState<{ rows: T[]; from: T[] } | null>(null)
  useEffect(() => {
    if (!find || isShort) { setLater(null); return }
    const found: T[] = []
    let at = 0
    let timer = 0
    const turn = () => {
      const until = performance.now() + 8
      while (at < rows.length && performance.now() < until) {
        if (textOf(at).includes(find)) found.push(rows[at])
        at += 1
      }
      if (at < rows.length) timer = window.setTimeout(turn, 0)
      else setLater({ rows: found, from: rows })
    }
    timer = window.setTimeout(turn, 0)
    return () => window.clearTimeout(timer)
  }, [rows, find, isShort, textOf])
  if (!find) return rows
  return atOnce ?? (later?.from === rows ? later.rows : rows)
}

/**
 * Which of a table's rows show, and in what order: Find, the filters, the sort.
 * Each is worked out once per change, from stored values, and a page that draws
 * the table again with the same rows and values costs no new sort.
 *
 * Where rows sit under one another, all of them are looked at, folded or not:
 * `matched` is what was found at any depth, `shown` the top rows that lead to it.
 */
export function useTableViewBlock<T>({ rows: given, rowKey, columns, shownKeys, sort, filterable, initialFilters, onFiltersChange, childrenOf, isTotalRow, countsTotalRows, countsTopRows }: {
  rows: T[]
  childrenOf?: (row: T, open: boolean) => T[]
  /** Its figures are the sum of what is under it: never counted beside them. */
  isTotalRow?: (row: T) => boolean
  countsTotalRows?: boolean
  countsTopRows?: boolean
  rowKey: (row: T) => string
  columns: ReadonlyArray<TableValueColumnBlock<T>>
  /** The columns on screen, joined by `|`: Find never matches words the person cannot see. */
  shownKeys: string
  sort: TableSortBlock | null
  /** Which columns get a filter: every one with a stored value, only those with a `filterValue`, or none. */
  filterable: 'all' | 'named' | 'none'
  initialFilters?: TableFiltersBlock
  onFiltersChange?: (filters: TableFiltersBlock, shownRows: T[]) => void
}) {
  const rows = useSameRows(given)
  const tree = useMemo(() => (childrenOf ? tableTreeBlock(rows, childrenOf) : null), [rows, childrenOf])
  const all = useSameRows(tree?.rows ?? rows)
  const [filters, setFilters] = useState<TableFiltersBlock>(initialFilters ?? {})
  const [ranges, setRanges] = useState<TableRangesBlock>({})
  const [words, setWords] = useState('')
  // The rows of one bar of the chart, by their keys: they stay when the page reads its rows again.
  const [picked, setPicked] = useState<{ label: string; keys: ReadonlySet<string> } | null>(null)

  const reads = useMemo(() => columns.map(column => tableColumnReadBlock(column, all)), [columns, all])
  const seen = useMemo(() => { const keys = new Set(shownKeys.split('|')); return reads.filter(read => keys.has(read.key)) }, [reads, shownKeys])
  const filterColumns = useMemo(() => (filterable === 'none' ? [] : columns.flatMap((column, at): Array<TableFilterColumnBlock<T>> => {
    if (column.filterValue) return [{ key: column.key, filterValue: column.filterValue }]
    const { stored, kind } = reads[at]
    // The first column names the row: each has its own, so there is nothing to tick.
    if (filterable !== 'all' || at === 0 || !stored || kind === 'number') return []
    // Days are ticked by month: a list of three hundred days is no choice.
    return [{ key: column.key, filterValue: kind === 'date' ? row => String(stored(row) ?? '').slice(0, 7) : row => stored(row) as string | null }]
  })), [columns, reads, filterable])
  const numberOf = useCallback((key: string) => reads.find(read => read.key === key && read.kind === 'number')?.stored, [reads])

  const kept = useSameRows(useMemo(
    () => rangeTableRowsBlock(filterTableRowsBlock(all, filterColumns, filters), numberOf, ranges),
    [all, filterColumns, filters, numberOf, ranges],
  ))
  const keyOf = useRef(rowKey)
  keyOf.current = rowKey
  const found = useFoundRows(kept, seen, words)
  const matched = useSameRows(useMemo(() => (picked ? found.filter(row => picked.keys.has(keyOf.current(row))) : found), [found, picked]))
  const isAll = matched.length === all.length
  // The bar of a chart is exactly its rows; what a filter or Find leaves keeps what is under it.
  const sight = useMemo(() => (tree && !isAll ? tableSightBlock(tree, new Set(matched.map(row => keyOf.current(row))), row => keyOf.current(row), !picked) : null), [tree, isAll, matched, picked])
  const shown = useSameRows(useMemo(() => (!tree ? matched : sight ? rows.filter(row => sight.inSight.has(keyOf.current(row))) : rows), [tree, sight, matched, rows]))
  const counted = useSameRows(isTotalRow ? matched.filter(row => !isTotalRow(row)) : matched)

  const told = useRef<T[] | null>(null)
  const tell = useRef(onFiltersChange)
  tell.current = onFiltersChange
  useEffect(() => {
    if (!tell.current || told.current === matched) return
    // What is under a row may come as new objects each time: the same rows are told once.
    const before = told.current
    if (tree && before?.length === matched.length && matched.every((row, at) => keyOf.current(row) === keyOf.current(before[at]))) return
    told.current = matched
    // A page reads values: "all" is none of them, and leaves nothing out.
    tell.current(Object.fromEntries(Object.entries(filters).filter(([, ticked]) => !isTableFilterAllBlock(ticked))), matched)
  }, [filters, matched, tree])

  // The order from before is kept while the rows and what they sort by are the same.
  const ordered = useRef<{ rows: T[]; key: string; direction: string; values: unknown[]; keys: Float64Array; sorted: T[] } | null>(null)
  const sorted = useMemo(() => {
    const read = sort && sortReadOf(columns, sort.key)
    if (!sort || !read) return shown
    const values = shown.map(read)
    const last = ordered.current
    const isSame = last !== null && last.rows === shown && last.key === sort.key && last.values.every((value, at) => Object.is(value, values[at]))
    if (isSame && last.direction === sort.direction) return last.sorted
    const keys = isSame ? last.keys : tableSortKeysBlock(values)
    const next = orderTableRowsBlock(shown, keys, sort.direction)
    ordered.current = { rows: shown, key: sort.key, direction: sort.direction, values, keys, sorted: next }
    return next
  }, [shown, columns, sort])

  /** How many rows these filters leave, of the table's own or of others (`rowsOf` of its views), counted as the bar counts them. */
  const countOf = useCallback((some: T[] | null, by: TableFiltersBlock, within: TableRangesBlock): number => {
    const own = !some ? tree : childrenOf && countsTopRows ? tableTreeBlock(some, childrenOf) : null
    const left = rangeTableRowsBlock(filterTableRowsBlock(own?.rows ?? some ?? all, filterColumns, by), numberOf, within)
    if (!countsTopRows || !own) return (isTotalRow && !countsTotalRows ? left.filter(row => !isTotalRow(row)) : left).length
    const { inSight } = tableSightBlock(own, new Set(left.map(row => keyOf.current(row))), row => keyOf.current(row), true)
    return (some ?? rows).filter(row => inSight.has(keyOf.current(row))).length
  }, [all, rows, tree, childrenOf, filterColumns, numberOf, isTotalRow, countsTotalRows, countsTopRows])

  const clear = useCallback(() => { setFilters({}); setRanges({}); setWords(''); setPicked(null) }, [])
  /** What is under one row, in the order the table is sorted by. */
  const inOrder = useCallback((some: T[]): T[] => {
    const read = sort && sortReadOf(columns, sort.key)
    return sort && read ? sortTableRowsBlock(some, read, sort.direction) : some
  }, [columns, sort])

  // How the table starts is not a search: its folded groups stay as the page wants them.
  const [first] = useState(filters)
  const search = words.trim() !== '' || picked || Object.keys(ranges).length > 0 || filters !== first
    ? JSON.stringify([words.trim(), picked?.label, ranges, filters]) : null
  return { rows, all, matched, counted, sight, search, inOrder, reads, shown, sorted, filters, setFilters, ranges, setRanges, filterColumns, words, setWords, picked, setPicked, countOf, clear }
}
