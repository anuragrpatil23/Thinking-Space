import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import { useTurnBlock } from '@/components/lego_blocks/hooks/units/useTurnBlock'
import { formatTabMonthBlock, formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { firstTableChartBlock, TABLE_CHART_COUNT_BLOCK, type TableChartChoiceBlock, type TableChartFieldBlock, type TableChartMeasureBlock } from '@/services/lego_blocks/units/tableChartBlock'
import { tableMonthOfBlock, type TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What was asked for: a heading's column, or the cells selected. */
export interface TableChartAskBlock<T> {
  keys: string[]
  /** The rows selected; left out for all the table shows. */
  rows?: T[]
  /** Without the turn: the chart does not come from the table. */
  atOnce?: boolean
}

/**
 * The shared table's other side: which columns its chart offers, what is
 * chosen, and the turn. Nothing is worked out before the chart is first asked for.
 */
export function useTableChartBlock<T>({ card, enabled, reads, shownKeys, rows, all, rowKey, rowWord, formatOf }: {
  card: RefObject<HTMLElement | null>
  enabled: boolean
  reads: ReadonlyArray<TableColumnReadBlock<T>>
  /** The columns on screen, the same list while they stay: the chart offers these. */
  shownKeys: string[]
  /** The rows the table shows now. */
  rows: T[]
  /** Every row it has: those selected are found again here when the rows come anew. */
  all: T[]
  rowKey: (row: T) => string
  /** What the table calls its rows. */
  rowWord: string
  /** How an amount of a column is written, when the page says. */
  formatOf: (key: string) => ((value: number) => string) | undefined
}) {
  const [side, turn] = useTurnBlock<'table' | 'chart'>(card, 'table')
  const [choice, setChoice] = useState<TableChartChoiceBlock | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  const keyOf = useRef(rowKey)
  keyOf.current = rowKey
  const pickedRows = useMemo(() => picked && all.filter(row => picked.has(keyOf.current(row))), [picked, all])
  const isChart = enabled && side === 'chart'

  const { fields, measures } = useMemo(() => {
    const seen = shownKeys.flatMap(key => reads.find(read => read.key === key && read.stored) ?? [])
    return {
      fields: seen.filter(read => read.kind !== 'number').map((read): TableChartFieldBlock<T> => {
        const isDate = read.kind === 'date'
        return {
          key: read.key,
          name: isDate ? `${read.name} (month)` : read.name,
          isDate,
          isName: read.key === shownKeys[0] && !isDate,
          of: isDate ? row => tableMonthOfBlock(read.stored!(row)) ?? '' : row => String(read.stored!(row) ?? ''),
          rank: isDate || read.key === shownKeys[0] ? undefined : read.rank,
          say: isDate ? month => formatTabMonthBlock(`${month}-01`) : read.say,
        }
      }),
      measures: [
        ...seen.filter(read => read.kind === 'number').map((read): TableChartMeasureBlock<T> => ({
          key: read.key,
          name: read.name,
          of: (row) => { const value = read.stored!(row); return typeof value === 'number' ? value : null },
          say: formatOf(read.key) ?? (value => formatTabNumberBlock(value)),
        })),
        { key: TABLE_CHART_COUNT_BLOCK, name: `Number of ${rowWord}`, say: (value: number) => formatTabNumberBlock(value) } satisfies TableChartMeasureBlock<T>,
      ],
    }
  // `formatOf` reads the columns the reads were made from.
  }, [reads, shownKeys, rowWord]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = useCallback((ask?: TableChartAskBlock<T>) => {
    const from = ask?.rows ?? rows
    const first = choice ?? firstTableChartBlock(from, fields, measures)
    const next = { ...first }
    if (ask?.keys.length) {
      const amounts = measures.filter(measure => ask.keys.includes(measure.key)).map(measure => measure.key)
      const kinds = fields.filter(field => ask.keys.includes(field.key))
      const name = fields.find(field => field.isName)
      if (amounts.length) next.y = amounts
      // A few rows are looked at one by one; more are put together by what they are.
      if (ask.rows && ask.rows.length <= 16 && name) { next.x = [name.key]; next.split = null }
      else {
        const by = kinds.filter(field => !field.isName).slice(0, 2).map(field => field.key)
        if (by.length) next.x = by
        else if (kinds.length && name) next.x = [name.key]
        if (next.x[0] === name?.key || next.x.includes(next.split ?? '')) next.split = null
      }
    }
    setChoice(next)
    setPicked(ask?.rows ? new Set(ask.rows.map(row => keyOf.current(row))) : null)
    turn('chart', ask?.atOnce)
  }, [rows, choice, fields, measures, turn])

  // A column hidden or gone since: what was chosen of it goes too.
  const valid = useMemo(() => {
    if (!choice) return null
    const x = choice.x.filter(key => fields.some(field => field.key === key))
    const y = choice.y.filter(key => measures.some(measure => measure.key === key))
    return { ...choice, x: x.length ? x : fields.slice(0, 1).map(field => field.key), y: y.length ? y : [TABLE_CHART_COUNT_BLOCK], split: fields.some(field => field.key === choice.split) ? choice.split : null }
  }, [choice, fields, measures])

  return {
    canChart: enabled && fields.length > 0,
    isChart,
    open,
    close: useCallback((atOnce?: boolean) => turn('table', atOnce), [turn]),
    choice: valid,
    setChoice,
    fields,
    measures,
    rows: pickedRows ?? rows,
    isPicked: picked !== null,
    allRows: useCallback(() => setPicked(null), []),
  }
}
