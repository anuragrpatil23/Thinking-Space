/** Parts whose colours can still be told apart, the large figure's own not counted. */
export const MOST_PARTS_BLOCK = 10
/** Figures are rounded before they are written: 33%, 33% and 33% are a whole. More than this is missing. */
const ROUNDED = 0.01

type History = ReadonlyArray<number | null>
export const hasLineBlock = (history: History | undefined): history is History =>
  (history ?? []).filter(value => typeof value === 'number' && Number.isFinite(value)).length > 1

/** Why a line under each figure would show nothing, or null. */
export function whyNoLinesBlock(histories: ReadonlyArray<History | undefined>): string | null {
  return histories.some(hasLineBlock) ? null : 'no figure has a `history` of two numbers or more'
}

/**
 * Why these amounts are no whole cut in parts, or null when they are: two to
 * ten, each known, none below zero, and together the whole to within 1%.
 */
export function whyNoWholeBlock({ parts, own, whole }: {
  parts: ReadonlyArray<number | undefined>
  /** The large figure's amount, when it is a part too: what is left. */
  own?: number
  whole?: number
}): string | null {
  if (whole === undefined || !Number.isFinite(whole) || whole <= 0) return '`whole` is missing, or not above zero'
  if (parts.some(part => part === undefined || !Number.isFinite(part))) return 'a row has no `amount`'
  const amounts = [...parts as number[], ...(own === undefined ? [] : [own])]
  if (amounts.length < 2) return 'one part alone is no whole cut in parts'
  if (parts.length > MOST_PARTS_BLOCK) return `more than ${MOST_PARTS_BLOCK} parts cannot be told apart`
  if (!amounts.every(amount => amount >= 0)) return 'a part is below zero'
  const sum = amounts.reduce((total, amount) => total + amount, 0)
  return Math.abs(sum - whole) <= whole * ROUNDED ? null : `the parts come to ${sum}, and the whole is ${whole}`
}
