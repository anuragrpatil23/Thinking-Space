import type { ReactNode } from 'react'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What a figure is made of: its rows, whether they come to it, what else there is to say of it, and the papers behind it.

/** Something else of the same thing: another column of its row. */
export interface MadeOfFactBlock {
  label: string
  value: ReactNode
  /** What this one is made of: it then takes the place of the figure. */
  madeOf?: () => MadeOfStepBlock
}

/** What it rests on: a receipt, a scan, a note. */
export interface MadeOfPaperBlock {
  id: string
  /** "weighing slip, Jun 28" */
  label: string
  /** A PDF, a picture, a spreadsheet (.xlsx, .xls, .csv; in the desktop app) or a note in one of the tab's folders, shown as it is. */
  path?: string
  /** Of a PDF, from 1. */
  page?: number
  /** Of a spreadsheet, by name; the first when left out. */
  sheet?: string
  /** Of a spreadsheet, the row it is about, from 1 as Excel counts: marked, and in sight. */
  row?: number
  /** Or drawn by the tab. */
  draw?: () => ReactNode
}

interface MadeOfBesideBlock {
  /** What it is: "Bed by the wall · June". */
  title: string
  facts?: MadeOfFactBlock[]
  papers?: MadeOfPaperBlock[]
  /** The tab's own content in the panel or the card, such as a form to correct an entry; `onBack` returns to the step before. */
  draw?: (onBack: () => void) => ReactNode
  /** Goes to the thing itself: a page of the tab, a form. */
  onOpen?: () => void
}

/** A thing without a figure in question: what there is to say of it, and its papers. */
export interface MadeOfLookBlock extends MadeOfBesideBlock {
  /** Its name as it is drawn, where that is more than the title's words. */
  heading?: ReactNode
  amount?: undefined
  rows?: undefined
}

export type MadeOfStepBlock = MadeOfBlock | MadeOfLookBlock

/** Where it opens first: `card`, a quick look beside the figure with a button to the panel, or at once in the `panel` over the page. */
export type MadeOfPlaceBlock = 'card' | 'panel'

export interface MadeOfRowBlock {
  id: string
  label: string
  /** YYYY-MM-DD, when it has a day. */
  day?: string | null
  /** A quiet second line: "3 baskets". */
  detail?: string
  /** Its part of the figure. */
  amount: number | null
  /** The head it stands under, with a subtotal: "Interest". The heads come in the order of their first rows. */
  group?: string
  /** Goes to the thing itself: a page of the tab, a file, a form. A card closes; the panel stays under what opens over the page, and goes with the page. */
  onOpen?: () => void
  /** Or one step further in: what this part is made of in turn, or only its facts and papers. Made when it is opened. */
  madeOf?: () => MadeOfStepBlock
}

export interface MadeOfLikeBlock {
  rows: unknown[]
  columns: Array<DataTableColumnBlock<unknown>>
  rowKey: (row: unknown) => string
}

export interface MadeOfBlock extends MadeOfBesideBlock {
  /** The figure itself, as a number: the rows are added up and held against it. */
  amount: number
  /** The figure as it stands on the page, where that is not `amount` written by `format`: an average over the rows' own amounts. */
  words?: string
  /** How its amounts are written: "412 kg". */
  format?: (amount: number) => string
  rows: MadeOfRowBlock[]
  /** The shared table says it of a group's sum: its rows as they stand there, for the panel. Each has the id of its row above. */
  like?: MadeOfLikeBlock
  /** `false` for an average, a count, a highest: its rows are shown, and nothing is said of what they come to. */
  addsUp?: boolean
  /** One quiet line under the figure: "at the prices of that day". */
  note?: string
}

/** The rows under their heads, each with what they come to; one part without a name where no row has a head. */
export function madeOfGroupsBlock(rows: readonly MadeOfRowBlock[]): Array<{ name: string; sum: number; rows: MadeOfRowBlock[] }> {
  const groups = new Map<string, { name: string; sum: number; rows: MadeOfRowBlock[] }>()
  for (const row of rows) {
    const name = row.group ?? ''
    const group = groups.get(name) ?? { name, sum: 0, rows: [] }
    group.rows.push(row)
    group.sum += row.amount ?? 0
    groups.set(name, group)
  }
  return [...groups.values()]
}

export const madeOfWordsBlock = ({ format }: Pick<MadeOfBlock, 'format'>, amount: number): string => (format ?? (value => formatTabNumberBlock(value)))(amount)

export interface MadeOfSumBlock {
  sum: number
  /** What is in the figure and not in the rows; below zero when the rows come to more. 0 when they come to it. */
  left: number
}

/**
 * What the rows come to, against the figure; null where they are not meant to. They come to it when both are written
 * the same, or are apart by no more than half a hundredth for each row, which is what rounding takes.
 */
export function madeOfSumBlock(made: MadeOfBlock): MadeOfSumBlock | null {
  if (made.addsUp === false) return null
  const sum = made.rows.reduce((total, row) => total + (row.amount ?? 0), 0)
  const left = made.amount - sum
  const isSame = Math.abs(left) <= 0.005 * (made.rows.length + 1) || madeOfWordsBlock(made, sum) === madeOfWordsBlock(made, made.amount)
  return { sum, left: isSame ? 0 : left }
}

/** One press further in: a row of the split, or another figure of the same thing. */
export type MadeOfPressBlock = { row: string } | { fact: string }

/**
 * The way down from `root`, each step made anew, so that it says what is so now; as far as it still leads.
 * Another figure of the same thing is no step down: it takes the place of the one before, and does not stand in the trail.
 */
export function madeOfTrailBlock(root: () => MadeOfStepBlock, path: readonly MadeOfPressBlock[]): Array<{ step: MadeOfStepBlock; path: MadeOfPressBlock[] }> {
  const trail = [{ step: root(), path: [] as MadeOfPressBlock[] }]
  for (const press of path) {
    const { step, path: before } = trail[trail.length - 1]
    if ('fact' in press) {
      const next = step.facts?.find(fact => fact.label === press.fact)?.madeOf?.()
      if (next) trail[trail.length - 1] = { step: next, path: [...before, press] }
      continue
    }
    const next = step.rows?.find(row => row.id === press.row)?.madeOf?.()
    if (!next) break
    trail.push({ step: next, path: [...before, press] })
  }
  return trail
}
