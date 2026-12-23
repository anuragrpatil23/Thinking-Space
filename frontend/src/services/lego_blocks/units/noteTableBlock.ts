// A table written in a note, as rows and columns the shared table can sort, add
// up and chart (NoteTableBlock). What a column holds is guessed from its words.
// Nothing here is ever written back.

export interface NoteTableColumnBlock {
  /** Its figures can be added up. */
  isFigure: boolean
  /** How a total of it is written: "$1,204", "43.9 kg". */
  formatValue?: (value: number) => string
  /** Holds sentences: it needs room to be read. */
  isLong: boolean
  /** Holds figures or days, which are never broken in two. */
  isWhole: boolean
}

/** What people write where there is nothing. */
const NOTHING = /^(?:|[-–—]+|n\/?a)$/i
const FIGURE = /^([-−+]?)(\p{Sc}?)([-−]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s?(?:%|[\p{L}°µ][\p{L}°/²³]{0,7}))?$/u
const LONG_WORDS = 24
const DAY = /^\d{4}-\d{2}-\d{2}$/

interface Figure { value: number; money: string; unit: string }

function readFigure(words: string): Figure | null {
  const found = FIGURE.exec(words)
  if (!found) return null
  const [, sign, money, inner, whole, part = '', unit = ''] = found
  // "007" and a telephone number are names, not amounts.
  if (/^0\d/.test(whole)) return null
  const isLess = /[-−]/.test(sign + inner)
  return { value: Number(whole.replace(/,/g, '') + part) * (isLess ? -1 : 1), money, unit }
}

/** The stored value of a cell: a figure where its column holds figures, else its words; `null` for an empty one. */
export function noteTableValueBlock(words: string, column: NoteTableColumnBlock): string | number | null {
  const own = words.trim()
  if (!column.isFigure) return own || null
  return readFigure(own)?.value ?? null
}

/** What a column holds. Every filled cell must be a figure in the same unit: dollars and pounds have no total together. */
export function noteTableColumnBlock(cells: readonly string[]): NoteTableColumnBlock {
  const filled = cells.map(cell => cell.trim()).filter(cell => !NOTHING.test(cell))
  const isLong = filled.some(cell => cell.length > LONG_WORDS)
  const figures = filled.map(readFigure)
  const [first] = figures
  const isYears = filled.length > 0 && filled.every(cell => /^(?:1[89]|2[01])\d\d$/.test(cell))
  if (!first || isYears || !figures.every(one => one && one.money === first.money && one.unit.trim() === first.unit.trim())) return { isFigure: false, isLong, isWhole: filled.length > 0 && filled.every(cell => DAY.test(cell)) }
  const { money, unit } = first
  return {
    isFigure: true,
    isLong,
    isWhole: true,
    formatValue: value => `${value < 0 ? '−' : ''}${money}${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: money && !Number.isInteger(value) ? 2 : 0, maximumFractionDigits: 6 })}${unit}`,
  }
}
