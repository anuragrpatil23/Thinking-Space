import type { EpubMarkViewBlock } from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import type { LiveReadingMarkBlock, ReadingMarkBlock, ReadingMarksSessionOrch } from '@/services/orchestrators/readingMarksOrch'

/* A book without a layout engine. jsdom measures nothing, so the page is made
   up: paragraph `i` starts at (40, 100 + 100 i), is 400 wide and 20 high, one
   line, and each letter is 8 wide. The view does what foliate does with marks:
   it works out a CFI's range, asks for the drawing, and puts it in the
   section's overlay. */

export const PARAGRAPH = { left: 40, top: 100, step: 100, width: 400, height: 20, letter: 8 }
const FRAME = { left: 200, top: 50 }
const SVG = 'http://www.w3.org/2000/svg'

export function letterAt(paragraph: number, offset: number) {
  return { x: PARAGRAPH.left + offset * PARAGRAPH.letter + 1, y: PARAGRAPH.top + paragraph * PARAGRAPH.step + 10 }
}

function boxOf(doc: Document, node: Node, start: number, end: number): DOMRect {
  const element = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node) as Element
  const index = Array.from(doc.querySelectorAll('p')).indexOf(element as HTMLParagraphElement)
  const top = PARAGRAPH.top + index * PARAGRAPH.step
  return node.nodeType === Node.TEXT_NODE
    ? new DOMRect(PARAGRAPH.left + start * PARAGRAPH.letter, top, (end - start) * PARAGRAPH.letter, PARAGRAPH.height)
    : new DOMRect(PARAGRAPH.left, top, PARAGRAPH.width, PARAGRAPH.height)
}

function rectsOf(doc: Document, range: Range): DOMRect[] {
  if (range.startContainer.nodeType !== Node.TEXT_NODE) {
    const node = range.startContainer.childNodes[range.startOffset]
    return node ? [boxOf(doc, node, 0, 0)] : []
  }
  if (range.startContainer === range.endContainer) return [boxOf(doc, range.startContainer, range.startOffset, range.endOffset)]
  return [
    boxOf(doc, range.startContainer, range.startOffset, range.startContainer.textContent!.length),
    boxOf(doc, range.endContainer, 0, range.endOffset),
  ]
}

export function createMadeUpEpubView(sections: string[][]) {
  const contents: { doc: Document; index: number; frame: HTMLIFrameElement; overlayer: { element: SVGElement } }[] = []
  const drawn = new Map<string, SVGElement>()
  const calls: string[] = []

  const rangeOf = (doc: Document, cfi: string): Range | null => {
    const [, kind, a, from, b, to] = cfi.split(':')
    const paragraphs = doc.querySelectorAll('p')
    const range = doc.createRange()
    if (!paragraphs[Number(a)]) return null
    if (kind === 'block') range.selectNode(paragraphs[Number(a)])
    else {
      range.setStart(paragraphs[Number(a)].firstChild!, Number(from))
      range.setEnd(paragraphs[Number(b)].firstChild!, Number(to))
    }
    return range
  }

  const events = new EventTarget()
  const view = Object.assign(events, {
    renderer: { getContents: () => contents },
    getCFI(index: number, range: Range) {
      const paragraphs = Array.from(contents.find((one) => one.index === index)?.doc.querySelectorAll('p') ?? [])
      const at = (node: Node) => paragraphs.findIndex((one) => one.contains(node))
      if (range.startContainer.nodeType !== Node.TEXT_NODE) {
        return `${index}:block:${paragraphs.indexOf(range.startContainer.childNodes[range.startOffset] as HTMLParagraphElement)}`
      }
      if (at(range.startContainer) < 0) throw new Error('not in this section')
      return `${index}:text:${at(range.startContainer)}:${range.startOffset}:${at(range.endContainer)}:${range.endOffset}`
    },
    async addAnnotation({ value }: { value: string }) {
      calls.push(`add ${value}`)
      const section = contents.find((one) => one.index === Number(value.split(':')[0]))
      const range = section && rangeOf(section.doc, value)
      if (!section || !range) return
      drawn.get(value)?.remove()
      drawn.delete(value)
      events.dispatchEvent(new CustomEvent('draw-annotation', { detail: {
        annotation: { value }, doc: section.doc,
        draw: (func: (rects: DOMRect[]) => SVGElement) => {
          const element = func(rectsOf(section.doc, range))
          section.overlayer.element.append(element)
          drawn.set(value, element)
        },
      } }))
    },
    async deleteAnnotation({ value }: { value: string }) {
      calls.push(`delete ${value}`)
      drawn.get(value)?.remove()
      drawn.delete(value)
    },
  }) as unknown as EpubMarkViewBlock

  return {
    view,
    calls,
    contents,
    overlayer: {
      highlight: (rects: unknown, options?: { color?: string }) => {
        const element = document.createElementNS(SVG, 'g')
        element.setAttribute('fill', options?.color ?? '')
        element.setAttribute('data-boxes', (rects as DOMRect[]).map((r) => `${r.left},${r.top},${r.width},${r.height}`).join(' '))
        return element
      },
    },
    /** What a section's overlay shows now. */
    overlay: (index: number) => contents.find((one) => one.index === index)?.overlayer.element.innerHTML ?? null,
    load(index: number): Document {
      const frame = document.createElement('iframe')
      document.body.append(frame)
      frame.getBoundingClientRect = () => new DOMRect(FRAME.left, FRAME.top, 480, 600)
      const doc = frame.contentDocument!
      doc.body.innerHTML = sections[index].map((text) => `<p>${text}</p>`).join('')
      const RangeOfFrame = (frame.contentWindow as unknown as { Range: { prototype: Range } }).Range
      RangeOfFrame.prototype.getClientRects = function rects(this: Range) { return rectsOf(doc, this) as unknown as DOMRectList }
      for (const element of doc.querySelectorAll('p')) {
        element.getClientRects = () => [boxOf(doc, element, 0, 0)] as unknown as DOMRectList
      }
      Object.assign(doc, { caretRangeFromPoint: (x: number, y: number) => {
        const element = doc.querySelectorAll('p')[Math.floor((y - PARAGRAPH.top) / PARAGRAPH.step)]
        if (!element || (y - PARAGRAPH.top) % PARAGRAPH.step > 40) return null
        const range = doc.createRange()
        const length = element.textContent!.length
        range.setStart(element.firstChild!, Math.max(0, Math.min(length, Math.floor((x - PARAGRAPH.left) / PARAGRAPH.letter))))
        return range
      } })
      contents.push({ doc, index, frame, overlayer: { element: document.createElementNS(SVG, 'svg') } })
      events.dispatchEvent(new CustomEvent('load', { detail: { doc, index } }))
      events.dispatchEvent(new CustomEvent('create-overlay', { detail: { index } }))
      return doc
    },
    unload(index: number) {
      const at = contents.findIndex((one) => one.index === index)
      if (at >= 0) contents.splice(at, 1)[0].frame.remove()
    },
  }
}

/** A pointer event with the Pencil's fields, which jsdom's own lacks. Returns whether the page was told to leave it alone. */
export function pencil(doc: Document, type: string, point: { x: number; y: number }, more: Record<string, unknown> = {}): boolean {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { pointerType: 'pen', pointerId: 7, clientX: point.x, clientY: point.y, ...more })
  doc.body.dispatchEvent(event)
  return event.defaultPrevented
}

/** The store, in memory. */
export function createMadeUpMarkSession(source: ReadingMarksSessionOrch['source'], log: string[] = []): ReadingMarksSessionOrch {
  const marks = new Map<string, ReadingMarkBlock>()
  const listeners = new Set<() => void>()
  let live: readonly LiveReadingMarkBlock[] = []
  const changed = () => {
    live = [...marks].filter(([, mark]) => mark.del === 0).map(([id, mark]) => ({ id, mark }) as LiveReadingMarkBlock)
    for (const listener of [...listeners]) listener()
  }
  return {
    source,
    ready: Promise.resolve(),
    getLive: () => live,
    has: (id) => marks.has(id),
    get: (id) => marks.get(id) ?? null,
    getStatus: () => 'saved',
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    put: (id, mark) => { log.push(`put ${id} ${JSON.stringify(mark)}`); marks.set(id, { ...mark, upd: Date.now() }); changed() },
    remove: (id) => {
      log.push(`remove ${id}`)
      const mark = marks.get(id)
      if (mark) marks.set(id, { ...mark, del: Date.now() } as ReadingMarkBlock)
      changed()
    },
    flush: async () => undefined,
    reload: async () => undefined,
    close: () => { log.push('close') },
  }
}
