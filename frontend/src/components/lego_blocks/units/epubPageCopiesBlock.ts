// Copies of an EPUB's pages to turn with: the section's document, serialized once
// and shown in script-free iframes, each clipped to one page.

function serializeDocumentBlock(doc: Document): { markup: string; type: string } {
  const type = doc.contentType || 'text/html'
  if (type === 'text/html') return { markup: `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`, type }
  return { markup: new XMLSerializer().serializeToString(doc), type }
}

export interface GhostSpecBlock {
  /** Where the clipped page sits, relative to the stage. */
  left: number
  width: number
  /** The document x showing at the sheet's left edge. */
  offset: number
  /** The page's text column within the sheet. Only this shows text; the
      rest of the sheet is paper, as on the live page, which crops to its
      column — uncropped, a full-width sheet showed strips of the
      neighbouring pages in its margins. */
  window: { left: number; width: number }
}

export interface EpubPageCopiesBlock {
  /** The width of the pages showing: how far one turn moves through the document. */
  size: number
  stageRect: DOMRect
  sheetWidth: number
  sheetHeight: number
  /** The spine's stage x, in a spread. */
  spine: number
  docAtBlock: (stageX: number, shift: number) => number
  windowForBlock: (sheetLeft: number) => { left: number; width: number }
  makeGhostBlock: (spec: GhostSpecBlock, parent?: HTMLElement) => HTMLElement
  /** Everything put on the stage for this turn; the turn takes it away. */
  created: HTMLElement[]
  loads: Promise<void>[]
  release: () => void
}

/** Measures the live page and makes copies that lie exactly on it. */
export function createEpubPageCopiesBlock({ doc, frame, renderer, stage, spread, paper }: {
  doc: Document
  frame: HTMLElement
  renderer: HTMLElement & { readonly size: number }
  stage: HTMLElement
  spread: boolean
  paper: string
}): EpubPageCopiesBlock {
  const size = renderer.size
  const frameRect = frame.getBoundingClientRect()
  const stageRect = stage.getBoundingClientRect()
  /* foliate centres its page container in the renderer (equal margins either
     side), so the visible pages start half the leftover width in. The frame's
     own rect is not usable for this: it does not move as the pages scroll. */
  const rendererRect = renderer.getBoundingClientRect()
  const viewLeft = rendererRect.left + (rendererRect.width - size) / 2 - stageRect.left
  const top = frameRect.top - stageRect.top
  const height = frameRect.height
  /* Every copy is a whole sheet — the book's full height, with the text set
     at the live page's margins. Cut to the text block, a copy showed its own
     top and bottom edges and the turning leaf looked like floating type. */
  const sheetHeight = stageRect.height
  const docWidth = frameRect.width
  /* Where the visible spread starts in the section document. foliate keeps a
     blank page ahead of each section's content, so the document sits one
     page-width behind its scroll offset. Using `start` itself put every copy
     one spread ahead, and the landed leaf showed a page the live view was
     not on — the "refresh" at the end of a turn. Measured, not assumed. */
  /* Measured from the live frame rather than computed as `start - size`:
     the copies must put every glyph on exactly the live page's (fractional)
     pixel position, or text shimmers by a sub-pixel as a copy appears over
     the live page and again as it goes. */
  const docStart = stageRect.left + viewLeft - frameRect.left

  const { markup, type } = serializeDocumentBlock(doc)
  const url = URL.createObjectURL(new Blob([markup], { type }))
  const created: HTMLElement[] = []
  const loads: Promise<void>[] = []

  const makeGhostBlock = (spec: GhostSpecBlock, parent: HTMLElement = stage): HTMLElement => {
    const clip = document.createElement('div')
    Object.assign(clip.style, {
      position: 'absolute',
      left: `${spec.left}px`,
      top: '0',
      width: `${spec.width}px`,
      height: `${sheetHeight}px`,
      overflow: 'hidden',
      background: paper,
      pointerEvents: 'none',
      /* Under the spine shadow, which stays drawn across every page,
         turning or not — see EpubBookFrameBlock. */
      zIndex: parent === stage ? '1' : 'auto',
      /* Hidden until every copy has loaded: shown at once, an unloaded copy
         is a blank sheet laid over the page for a few frames. */
      visibility: 'hidden',
    })
    const win = document.createElement('div')
    Object.assign(win.style, {
      position: 'absolute',
      left: `${spec.window.left}px`,
      top: '0',
      width: `${spec.window.width}px`,
      height: `${sheetHeight}px`,
      overflow: 'hidden',
    })
    clip.append(win)
    const iframe = document.createElement('iframe')
    /* No allow-scripts: nothing in a copy can run, whatever the book holds.
       Same origin only so the copy can load the section's blob: resources. */
    iframe.setAttribute('sandbox', 'allow-same-origin')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1
    Object.assign(iframe.style, {
      position: 'absolute',
      left: `${-(spec.offset + spec.window.left)}px`,
      top: `${top}px`,
      width: `${docWidth}px`,
      height: `${height}px`,
      border: '0',
      pointerEvents: 'none',
    })
    loads.push(new Promise((resolve) => { iframe.addEventListener('load', () => resolve(), { once: true }) }))
    iframe.src = url
    win.append(iframe)
    parent.append(clip)
    created.push(clip)
    return clip
  }

  /* Sheets run from the spine to the book's edge, not just across the text
     column: a leaf the width of the column landed with its outer edge inside
     the page's real edge. The spine is the book's centre. */
  const sheetWidth = spread ? stageRect.width / 2 : stageRect.width
  const spine = spread ? sheetWidth : 0
  /** The document x showing at a stage x, shifted by whole spreads. */
  const docAtBlock = (stageX: number, shift: number) => docStart + (stageX - viewLeft) + shift
  /** The text column of the page on the sheet whose left edge is at stage x
      `sheetLeft`, in that sheet's coordinates. */
  const windowForBlock = (sheetLeft: number) => {
    if (!spread) return { left: viewLeft - sheetLeft, width: size }
    const pageStart = sheetLeft < spine ? viewLeft : viewLeft + size / 2
    return { left: pageStart - sheetLeft, width: size / 2 }
  }

  return {
    size, stageRect, sheetWidth, sheetHeight, spine, docAtBlock, windowForBlock, makeGhostBlock, created, loads,
    release: () => URL.revokeObjectURL(url),
  }
}
