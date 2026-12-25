// Where the caret stands in a plain <input> or <textarea>. The browser does not say, so the same text is laid out
// once more, out of sight, in the field's own type, and the place is read there. What it cannot know for sure it
// answers with null, and the browser's own caret stays (nativeCaretBlock.ts).

/** From the field's padding box, in its own pixels: a zoomed board or a scrolled panel changes nothing in it. */
export interface CaretPlaceBlock {
  x: number
  y: number
  height: number
  /** How wide the padding box is (an input's `clientWidth` is not that: in Chromium it leaves the padding out). */
  reach: number
}

type Field = HTMLInputElement | HTMLTextAreaElement

/** The kinds of input that say where their caret is, and show their text as it is. */
const KNOWN_TYPES = new Set(['text', 'search', 'tel', 'url'])
/** A long text is laid out again at each key. */
const LONGEST = 10_000
/** Hebrew, Arabic and their neighbours, and the marks that turn the direction. */
const OTHER_WAY = /[\u0590-\u08FF\u200F\u202A-\u202E\u2066-\u2069\uFB1D-\uFDFF\uFE70-\uFEFC]/
/** Stands at the end of the copy: a caret after the last letter, or on a new empty line, has something to stand before. */
const END = '\u200B'

const TYPE = [
  'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-kerning', 'font-optical-sizing',
  'font-feature-settings', 'font-variation-settings', 'font-variant-ligatures', 'font-variant-caps', 'font-variant-numeric',
  'font-variant-alternates', 'font-variant-east-asian', 'letter-spacing', 'word-spacing', 'text-transform',
  'text-rendering', 'tab-size', 'line-height', 'word-break', 'overflow-wrap', 'line-break', 'hyphens',
]

export interface CaretMeasureBlock {
  place: () => CaretPlaceBlock | null
  /** The field's size or look changed. */
  forget: () => void
  end: () => void
}

/** Whether a field's caret can be known at all. */
export function caretIsKnownBlock(field: Element | null): field is Field {
  if (!field?.hasAttribute('data-caret')) return false
  return field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && KNOWN_TYPES.has(field.type))
}

/** Keeps the copy of one field's text for as long as that field has the keyboard. */
export function measureCaretBlock(field: Field): CaretMeasureBlock {
  const isLines = field instanceof HTMLTextAreaElement
  const copy = document.createElement('div')
  copy.setAttribute('aria-hidden', 'true')
  const text = document.createTextNode(END)
  copy.append(text)
  const range = document.createRange()
  /** What of the field's own look the place is worked out with; null where it cannot be. */
  let look: { left: number; top: number; width: number; height: number; align: string; reach: number } | null | undefined

  const readLook = () => {
    const style = getComputedStyle(field)
    const px = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0
    if (style.direction !== 'ltr' || style.writingMode !== 'horizontal-tb' || style.backgroundImage !== 'none' && !field.hasAttribute('data-ltm-caret') || px('text-indent') !== 0) return null
    copy.style.cssText = `position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;contain:layout style;margin:0;padding:0;border:0;${TYPE.map(name => `${name}:${style.getPropertyValue(name)}`).join(';')}`
    const borders = [px('border-left-width'), px('border-right-width')]
    const isBorderBox = style.boxSizing === 'border-box'
    const paddings = px('padding-left') + px('padding-right')
    const bar = isLines ? Math.max(0, field.offsetWidth - field.clientWidth - Math.round(borders[0] + borders[1])) : 0
    const width = px('width') - (isBorderBox ? paddings + borders[0] + borders[1] : 0) - bar
    const height = px('height') - (isBorderBox ? px('padding-top') + px('padding-bottom') + px('border-top-width') + px('border-bottom-width') : 0)
    if (width <= 0 || height <= 0) return null
    copy.style.whiteSpace = isLines ? style.whiteSpace : 'pre'
    copy.style.width = isLines ? `${width}px` : 'max-content'
    copy.style.textAlign = isLines ? style.textAlign : 'left'
    return { left: px('padding-left'), top: px('padding-top'), width, height, align: style.textAlign, reach: width + paddings }
  }

  const rectAt = (at: number, to = at) => {
    range.setStart(text, at)
    range.setEnd(text, to)
    const rects = range.getClientRects()
    return rects.length > 0 ? rects[rects.length - 1] : null
  }

  return {
    forget: () => { look = undefined },
    end: () => copy.remove(),
    place: () => {
      const { value, selectionStart: at, selectionEnd } = field
      if (at === null || at !== selectionEnd || value.length > LONGEST || OTHER_WAY.test(value)) return null
      if (field.readOnly || field.disabled || field.matches(':autofill')) return null
      if (!copy.isConnected) document.body.append(copy)
      if (look === undefined) look = readLook()
      if (!look) return null
      if (text.data !== value + END) text.data = value + END
      const caret = rectAt(at)
      if (!caret) return null
      const box = copy.getBoundingClientRect()
      let x = caret.left - box.left
      if (isLines) {
        // Where a line breaks by itself, one place in the text is two on the screen: the end of a line and the start of the next.
        if (at > 0 && value[at - 1] !== '\n') {
          const before = rectAt(at - 1, at)
          if (!before || Math.abs(before.top - caret.top) > 1) return null
        }
        return { x: look.left + x, y: look.top + caret.top - box.top, height: caret.height, reach: look.reach }
      }
      if (box.width <= look.width) {
        const room = look.width - box.width
        if (look.align === 'center' || look.align === '-webkit-center') x += room / 2
        else if (look.align === 'right' || look.align === 'end' || look.align === '-webkit-right') x += room
      } else {
        x -= field.scrollLeft
        // A letter's width past an edge: the browser has not scrolled to it yet, or scrolls another way than this knows.
        if (x < -1 || x > look.width + 1) return null
      }
      return { x: look.left + x, y: look.top + (look.height - caret.height) / 2, height: caret.height, reach: look.reach }
    },
  }
}
