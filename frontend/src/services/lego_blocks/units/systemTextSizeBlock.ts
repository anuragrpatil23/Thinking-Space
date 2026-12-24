/** The system's body text at its usual size, in points. Everything is said against it. */
export const USUAL_BODY_SIZE_BLOCK = 17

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
}

const part = (scale: number, share: number, most: number) =>
  Math.round(Math.min(most, 1 + Math.max(0, scale - 1) * share) * 1000) / 1000

/** How far each kind of text grows when the system's body text is `bodySize` points. Under the usual size only what is read shrinks: the rest is as small as it may be. */
export function textGrowthBlock(bodySize: number): TextGrowthBlock {
  const scale = Math.min(53, Math.max(14, bodySize)) / USUAL_BODY_SIZE_BLOCK
  return {
    size: scale < 1 ? 'small' : scale === 1 ? 'usual' : scale < 1.6 ? 'large' : 'largest',
    read: Math.round(scale * 1000) / 1000,
    text: part(scale, 0.5, 1.7),
    small: part(scale, 0.3, 1.35),
    title: part(scale, 0.25, 1.35),
  }
}
