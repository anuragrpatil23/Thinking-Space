/** The system's body text at its usual size, in points. Everything is said against it. */
export const USUAL_BODY_SIZE_BLOCK = 17

const TOP_BODY_SIZE = 53

export interface TextGrowthBlock {
  /** `large` from one step over the usual size; `largest` from the first accessibility size, where what stood side by side goes under one another. */
  size: 'small' | 'usual' | 'large' | 'largest'
  /** What is read (a note, a book, an article): all the way with the system. */
  read: number
  /** Words of the pages: rows, tables, descriptions. */
  text: number
  /** Labels, captions and what stands on a control: a little, and to a limit. */
  small: number
  /** Titles, large already. */
  title: number
  /** 1 at the usual size, 0 at the very top: what is read comes closer together in its lines, and its headings nearer to its text, the larger it is. */
  ease: number
}

const part = (scale: number, share: number, most: number) =>
  Math.round(Math.min(most, 1 + Math.max(0, scale - 1) * share) * 1000) / 1000

/** How far each kind of text grows when the system's body text is `bodySize` points. Under the usual size only what is read shrinks: the rest is as small as it may be. */
export function textGrowthBlock(bodySize: number): TextGrowthBlock {
  const size = Math.min(TOP_BODY_SIZE, Math.max(14, bodySize))
  const scale = size / USUAL_BODY_SIZE_BLOCK
  return {
    size: scale < 1 ? 'small' : scale === 1 ? 'usual' : scale < 1.6 ? 'large' : 'largest',
    read: Math.round(scale * 1000) / 1000,
    text: part(scale, 0.5, 1.7),
    small: part(scale, 0.3, 1.35),
    title: part(scale, 0.25, 1.35),
    ease: Math.round(Math.min(1, (TOP_BODY_SIZE - size) / (TOP_BODY_SIZE - USUAL_BODY_SIZE_BLOCK)) * 1000) / 1000,
  }
}

let current = textGrowthBlock(USUAL_BODY_SIZE_BLOCK)
const listeners = new Set<() => void>()

/** How far text grows now, for what the style sheet cannot reach (the page of a book). */
export const readTextGrowthBlock = () => current
export function setTextGrowthBlock(next: TextGrowthBlock): void {
  current = next
  listeners.forEach(listener => listener())
}
export function subscribeTextGrowthBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The space between lines at that growth: as chosen at the usual size, 1.3 at the very top. */
export const easedLineHeightBlock = (lineHeight: number, ease: number) =>
  lineHeight <= 1.3 ? lineHeight : Math.round((1.3 + (lineHeight - 1.3) * ease) * 100) / 100

/** A size given in a style and not by a class, that grows as the named sizes do. The same length as ever at the usual size. */
export const grownSizeBlock = (px: number, kind: 'read' | 'text' | 'small' | 'title' = 'text') => `calc(${px}px * var(--grow-${kind}, 1))`

/** A count or a per cent keeps its place at the end of a row however large the text is; only longer words go under the name. */
export const isShortValueBlock = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && value.length <= 4)
