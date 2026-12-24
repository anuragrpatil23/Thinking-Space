// Small helpers for the parts of a mounted diagram, which are made without a framework.

export function modelDiagramElBlock<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
export function modelDiagramButtonBlock(text: string, onClick: () => void): HTMLButtonElement {
  const b = modelDiagramElBlock('button', '', text); b.type = 'button'; b.addEventListener('click', onClick); return b
}

const ICON: Record<string, string> = {
  Notes: '<path d="M3 4h10M3 8h10M3 12h6"/>',
  'Full screen': '<path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"/>',
  'Exit full screen': '<path d="M6 3v3H3M13 6h-3V3M10 13v-3h3M3 10h3v3"/>',
  Detail: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M9.6 3v10M11 6h1M11 8h1"/>',
  Numbers: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M2.5 9.8h11M6.3 3v10"/>',
  'Zoom in': '<path d="M8 3.5v9M3.5 8h9"/>', 'Zoom out': '<path d="M3.5 8h9"/>',
  'Reset view': '<path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M3 2.8v2.6h2.6"/>', Run: '<path d="M5.2 3.6v8.8L12.4 8z" fill="currentColor" stroke-linejoin="round"/>',
}
/** Draw a button as an icon, named for a pointer and a screen reader; with its name beside it when asked. */
export function modelDiagramIconBlock(b: HTMLButtonElement, name: string, withText = false) {
  b.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${ICON[name]}</svg>${withText ? `<span>${name}</span>` : ''}`
  b.title = name; b.setAttribute('aria-label', name)
}

/** One stylesheet of this name per document, and always this engine's: a page that has already shown a drawing with an older
 *  engine (a hot reload, a second bundle) must not keep the older rules under newer markup. */
export function modelDiagramSheetBlock(doc: Document, id: string, css: string) {
  let st = doc.getElementById(id) as HTMLStyleElement | null
  if (!st) { st = doc.createElement('style'); st.id = id; doc.head.appendChild(st) }
  if (st.textContent !== css) st.textContent = css
}
