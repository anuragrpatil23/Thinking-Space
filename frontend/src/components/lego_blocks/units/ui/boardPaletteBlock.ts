// style-drift: palette (many colours on purpose, docs/contracts/UI-STYLES.md)
import './boardHandFont.css'
// The boards' palette (the fills of the notes on a canvas board), sampled from a
// 2023–25 Freeform board (2026-10-02) and first used on F9's gap boards:
// strong colours at 40% opacity (the idea header at 60%), as Freeform fills
// them, and in Display P3 as Freeform does (several are outside sRGB, which is
// why plain hex looked duller), so the canvas dots show through and each box reads as part of the
// sheet. At that opacity over white they give the pale shades the board shows.
// No borders, square corners. One place, so every board in the app reads as the
// same kind of sheet. The notes beside each fill say what F9 uses it for; a tab
// gives each fill one meaning of its own and keeps to it.

export const BOARD_FILL_BLOCK = {
  /** Position lists and grades — the board's lavender. */
  lavender: 'bg-[color:color(display-p3_0.753_0.831_1_/_0.4)] border-transparent dark:bg-[#26304a]',
  /** Timing ("1.5 months before the event"). */
  green: 'bg-[color:color(display-p3_0_0.922_0.267_/_0.4)] border-transparent dark:bg-[#1f4a2c]',
  /** Shape and totals ("Deep out of money, 7.6% in 2 days"). */
  salmon: 'bg-[color:color(display-p3_0.855_0_0.145_/_0.4)] border-transparent dark:bg-[#5a2a31]',
  /** Written notes and the header question. */
  pink: 'bg-[color:color(display-p3_0.973_0.686_0.675_/_0.4)] border-transparent dark:bg-[#4d2a3c]',
  /** The pair of boxes that names a part of the board ("Idea 2.4" beside its question, "Exp 4" beside what it tries). */
  rose: 'bg-[color:color(display-p3_0.86_0.42_0.68_/_0.4)] border-transparent dark:bg-[#4d2a44]',
  /** The quiet note beside a row ("Scaled this"). */
  faint: 'bg-[color:color(display-p3_0.973_0.804_0.792_/_0.4)] border-transparent dark:bg-[#3a2729]',
  /** Labels and the event box — the board's cyan. */
  cyan: 'bg-[color:color(display-p3_0.58_0.91_0.988_/_0.4)] border-transparent dark:bg-[#1d4250]',
  /** A dated position detail ("02/23/2023 GOOG 100 04/21/23 for 200$"). */
  detail: 'bg-[color:color(display-p3_0.714_0.949_1_/_0.4)] border-transparent dark:bg-[#183a42]',
  /** A method idea's header ("Idea 2 - Options are something interesting"). */
  idea: 'bg-[color:color(display-p3_0.949_0.635_0.208_/_0.6)] border-transparent dark:bg-[#5a4220]',
  /** A second, lighter green ("Version A"). */
  mint: 'bg-[color:color(display-p3_0.58_0.941_0.667_/_0.4)] border-transparent dark:bg-[#21402a]',
  /** Something not done yet that should be. */
  amber: 'bg-[color:color(display-p3_0.98_0.725_0.137_/_0.4)] border-transparent dark:bg-[#4a3a1c]',
  /** The goal and the idea in use, at the top of a tree. */
  sky: 'bg-[color:color(display-p3_0.373_0.725_0.961_/_0.4)] border-transparent dark:bg-[#1d3a4f]',
  white: 'bg-card border-border',
} as const

/** A small round mark in the board's pink, at full strength. */
export const BOARD_MARK_PINK_BLOCK = 'bg-[color:color(display-p3_0.973_0.686_0.675)] dark:bg-[#a8626f]'

/** The deep green of "Yes / Total cost = 35.7K". */
export const BOARD_BADGE_GREEN_BLOCK = 'bg-[color:color(display-p3_0.247_0.553_0.341)] text-white'
export const BOARD_BADGE_RED_BLOCK = 'bg-[#b4364a] text-white'

/** Freeform's dotted canvas, behind the board. */
export const BOARD_DOT_GRID_STYLE_BLOCK = {
  backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.22) 0.72px, transparent 1px)',
  backgroundSize: '26px 26px',
} as const

/** The face a board's statements are set in — read like a letter, not a form field. */
export const BOARD_SERIF_STYLE_BLOCK = { fontFamily: 'ui-serif, "New York", "Iowan Old Style", Charter, Georgia, serif' } as const

/** The boards' handwriting, for headings, dates and notes in the margin: Caveat in a
 *  heavy weight (a felt-tip stroke, as on the Freeform boards), then the system hands. */
export const BOARD_HAND_FONT_STYLE_BLOCK = { fontFamily: "'Board Hand', 'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive", fontWeight: 700 } as const

/** The orange of the hand-drawn time lines, month marks and "Net value" notes. */
export const BOARD_HAND_ORANGE_BLOCK = 'color(display-p3 0.929 0.451 0.176)'

// A named thing gets its own soft colour, the same one everywhere it appears
// (keyed by its name or id): [dot, ring].
const BOARD_PASTELS_BLOCK: Array<[string, string]> = [
  ['#F2A66B', '#F6C9A4'], // peach
  ['#7CC4A4', '#B5DECB'], // mint
  ['#A99BE0', '#CFC6EF'], // lavender
  ['#7DB5E6', '#B8D6F2'], // sky
  ['#E79AB4', '#F2C6D5'], // rose
  ['#D9BE5F', '#EADBA4'], // butter
]

export function boardPastelBlock(name: string): [string, string] {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return BOARD_PASTELS_BLOCK[hash % BOARD_PASTELS_BLOCK.length]
}
