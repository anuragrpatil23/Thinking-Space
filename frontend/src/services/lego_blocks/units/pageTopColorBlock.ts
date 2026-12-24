/**
 * The colour at the very top of what is on the screen. iOS draws a fade of its own behind the clock
 * and takes its colour from the shell, so when a page runs up to the clock (full screen, a sheet, a
 * note being read) the shell has to be told what that page looks like there, or a strip in another
 * colour stands over it. Asked of the page as drawn and not of each reader, so that a new surface or
 * paper cannot be forgotten.
 */

const CHANGED_EVENT = 'ltm-page-top-changed'

let brush: CanvasRenderingContext2D | null = null

/** Any CSS colour as red, green, blue (0 to 255) and how far it covers (0 to 1). */
function readColour(css: string): [number, number, number, number] | null {
  if (!brush) {
    const dot = document.createElement('canvas')
    dot.width = dot.height = 1
    brush = dot.getContext('2d', { willReadFrequently: true })
  }
  if (!brush) return null
  brush.clearRect(0, 0, 1, 1)
  brush.fillStyle = css
  brush.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
  return [r, g, b, a / 255]
}

/**
 * `#rrggbb`, or undefined when nothing there has a colour of its own. Read in the corner: what fills
 * the screen shows there (a book's desk, a note's paper), and not a sheet of a PDF that scrolls by.
 * What a search or a side sheet lays over the page is a veil: the page's colour, dimmed by it. Over a
 * picture (`onPicture`, Home's sky) there is no colour to read under a veil.
 */
export function readPageTopColorBlock(onPicture = false): string | undefined {
  const stack = document.elementsFromPoint(1, 1)
  const coloured = stack.map(at => readColour(getComputedStyle(at).backgroundColor))
  const top = coloured.findIndex(colour => !!colour && colour[3] > 0.05)
  const veil = coloured[top]
  const isVeil = !!veil && veil[3] <= 0.9
  if (isVeil && onPicture) return undefined
  const under = isVeil ? stack.slice(top + 1).find(at => !at.contains(stack[top])) : stack[0]
  for (let at: Element | null = under ?? null; at; at = at.parentElement) {
    const colour = readColour(getComputedStyle(at).backgroundColor)
    if (!colour || colour[3] <= 0.9) continue
    const seen = colour.slice(0, 3).map((part, i) => (isVeil ? Math.round(veil[i] * veil[3] + part * (1 - veil[3])) : part))
    return `#${seen.map(part => part.toString(16).padStart(2, '0')).join('')}`
  }
  return undefined
}

/** Whether light words are the ones that read on it. */
export function isDarkColorBlock(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 < 128
}

/** A page says its paper changed while it stood under the clock. */
export function pageTopChangedBlock(): void {
  window.dispatchEvent(new Event(CHANGED_EVENT))
}

export function onPageTopChangedBlock(listener: () => void): () => void {
  window.addEventListener(CHANGED_EVENT, listener)
  return () => window.removeEventListener(CHANGED_EVENT, listener)
}
