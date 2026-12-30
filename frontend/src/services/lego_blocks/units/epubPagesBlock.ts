/* The page numbers of an EPUB, which has no pages of its own: a page is what
   the reader shows as one, so a turn always moves by one (by two where the
   book lies open), as in a PDF. The engine lays out one section at a time, so
   only the open one's length is known. The others keep the length they had
   when they were open; one never opened is taken to be as densely set as those.
   From a section to the one beside it the count runs on, whatever was guessed. */

export interface EpubPageBlock {
  /** "12", or "12–13" for a book lying open. */
  label: string
  number: number
  /** 0 while it is not known. */
  total: number
}

export const EPUB_NO_PAGE_BLOCK: EpubPageBlock = { label: '', number: 0, total: 0 }

/** What the engine shows: a section, and which of its screens. */
export interface EpubScreenBlock {
  section: number
  /** From 1. */
  screen: number
  screens: number
}

/** What is known of a book in one layout: by section, its screens and the screens before it. */
export interface EpubPageCountBlock {
  layout: string
  screens: Record<number, number>
  before: Record<number, number>
}

/* A cover says little about how much text a page holds; this many ordinary pages speak beside it. */
const USUAL_PAGES_BLOCK = 4

export function createEpubPagesBlock({ sections, count, pagesPerScreen, usualPageSize }: {
  /** Their sizes in reading order; null for one that is not in it (a note on its own page). */
  sections: readonly (number | null)[]
  /** Kept up to date in place. */
  count: EpubPageCountBlock
  pagesPerScreen: 1 | 2
  /** How much of a section's size an ordinary page of this layout holds; 0 where every section is one page. */
  usualPageSize: number
}) {
  const { screens, before } = count
  let open: number | null = null
  /* The section whose place in the book was guessed, with no turn made since. */
  let guessed: number | null = null

  const order = sections.flatMap((size, section) => (size === null ? [] : [section]))
  const neighbour = (section: number, by: 1 | -1) => (order.includes(section) ? order[order.indexOf(section) + by] : undefined)
  const pageSize = () => {
    let size = USUAL_PAGES_BLOCK * usualPageSize
    let pages = USUAL_PAGES_BLOCK
    for (const section of order) {
      if (!screens[section]) continue
      size += sections[section] ?? 0
      pages += screens[section] * pagesPerScreen
    }
    return size / pages
  }
  const lengths = () => {
    const held = pageSize()
    return (section: number) => screens[section]
      ?? (held > 0 ? Math.max(1, Math.ceil((sections[section] ?? 0) / held / pagesPerScreen)) : 1)
  }
  const sum = (which: readonly number[]) => {
    const length = lengths()
    return which.reduce((all, section) => all + length(section), 0)
  }

  const place = (section: number, length: number) => {
    const from = open
    open = section
    if (section === order[0]) before[section] = 0
    else if (from !== null && from !== section && neighbour(from, 1) === section) before[section] = before[from] + screens[from]
    /* Never less than a screen for each section ahead of it. */
    else if (from !== null && from !== section && neighbour(from, -1) === section) before[section] = Math.max(order.indexOf(section), before[from] - length)
    else if (before[section] === undefined || (guessed === section && screens[section] !== length)) {
      screens[section] = length
      before[section] = sum(order.filter((each) => each < section))
      guessed = section
      return
    }
    if (from !== section) guessed = null
  }

  const at = ({ section, screen, screens: length }: EpubScreenBlock): EpubPageBlock => {
    place(section, length)
    screens[section] = length
    const shown = before[section] + Math.max(1, Math.min(screen, length))
    const number = (shown - 1) * pagesPerScreen + 1
    const total = (before[section] + length + sum(order.filter((each) => each > section))) * pagesPerScreen
    return { label: pagesPerScreen === 2 ? `${number}–${number + 1}` : String(number), number, total }
  }

  /** Where a typed page is: its section, and how far through that section's screens, 0 to 1. */
  const find = (page: number): { section: number; anchor: number } => {
    const wanted = Math.ceil(page / pagesPerScreen)
    const length = lengths()
    const here = open !== null && order.includes(open) ? order.indexOf(open) : 0
    let index = here
    let start = open === null ? 0 : before[open] ?? 0
    while (index > 0 && wanted <= start) { index -= 1; start -= length(order[index]) }
    while (index < order.length - 1 && wanted > start + length(order[index])) { start += length(order[index]); index += 1 }
    const long = length(order[index])
    return { section: order[index], anchor: long > 1 ? Math.max(0, Math.min((wanted - start - 1) / (long - 1), 1)) : 0 }
  }

  /** The screen a typed page led to bears its number. */
  const settle = (page: number, { section, screen }: EpubScreenBlock) => {
    if (section !== order[0]) before[section] = Math.max(order.indexOf(section), Math.ceil(page / pagesPerScreen) - screen)
    open = section
    guessed = null
  }

  return { at, find, settle }
}

/* Kept on this device for the books opened last, so a book opens at the number it was left at. */
const COUNTS_STORAGE_KEY_BLOCK = 'thinkspc:epub-page-counts'
const MAX_COUNTS_BLOCK = 20

function readCountsBlock(): [string, EpubPageCountBlock][] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(COUNTS_STORAGE_KEY_BLOCK) ?? '[]')
    return Array.isArray(stored) ? stored as [string, EpubPageCountBlock][] : []
  } catch {
    return []
  }
}

export function readEpubPageCountBlock(path: string, layout: string): EpubPageCountBlock {
  const kept = readCountsBlock().find((entry) => entry?.[0] === path)?.[1]
  return kept?.layout === layout && kept.screens && kept.before ? kept : { layout, screens: {}, before: {} }
}

export function writeEpubPageCountBlock(path: string, count: EpubPageCountBlock): void {
  try {
    const others = readCountsBlock().filter((entry) => entry?.[0] !== path)
    window.localStorage.setItem(COUNTS_STORAGE_KEY_BLOCK, JSON.stringify([[path, count], ...others].slice(0, MAX_COUNTS_BLOCK)))
  } catch {
    /* It is counted again. */
  }
}
