import { formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What a figure is made of: its rows, and whether they come to it.

export interface MadeOfRowBlock {
  id: string
  label: string
  /** YYYY-MM-DD, when it has a day. */
  day?: string | null
  /** A quiet second line: "3 baskets". */
  detail?: string
  /** Its part of the figure. */
  amount: number | null
  /** Goes to the thing itself: a page of the tab, a file, a form. The card closes. */
  onOpen?: () => void
  /** Or: what this part is made of in turn. Made only when it is opened. */
  madeOf?: () => MadeOfBlock
}

export interface MadeOfBlock {
  /** What the figure is: "Bed by the wall · June". */
  title: string
  /** The figure itself, as a number: the rows are added up and held against it. */
  amount: number
  /** The figure as it stands on the page, where that is not `amount` written by `format`: an average over the rows' own amounts. */
  words?: string
  /** How its amounts are written: "412 kg". */
  format?: (amount: number) => string
  rows: MadeOfRowBlock[]
  /** `false` for an average, a count, a highest: its rows are shown, and nothing is said of what they come to. */
  addsUp?: boolean
  /** One quiet line under the figure: "at the prices of that day". */
  note?: string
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
