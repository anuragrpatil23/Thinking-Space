// The picture that went in, for a model that reads one: a small card in the stage's corner; a click makes it large.
import { modelDiagramElBlock as el } from './modelDiagramDomBlock'
import type { ModelValues } from './modelDiagramFormatBlock'

export function createModelDiagramPictureCardBlock({ load, onLoaded }: {
  /** An address an <img> can show for this input's picture; null when it has none. */
  load?: (input: string) => Promise<string | null>
  /** The picture of this input has arrived. */
  onLoaded: (input: string) => void
}) {
  let disposed = false
  const pic = el('div', 'pic'), picImg = el('img'), picCap = el('span', '')
  pic.append(picImg, picCap); pic.hidden = true; pic.title = 'The picture that went in. Click to make it larger.'; picImg.alt = 'The picture that went in'
  pic.addEventListener('click', () => pic.classList.toggle('big'))
  const pics = new Map<string, string | null>()
  return {
    element: pic,
    /** Fetched once per input, and only for an input that has one. */
    update(name: string | null, v: ModelValues | undefined) {
      if (name && v?.picture && load && !pics.has(name)) {
        pics.set(name, null)
        load(name).then((url) => { if (disposed) return; pics.set(name, url); if (url) onLoaded(name) }, () => {})
      }
      const url = name && v?.picture ? pics.get(name) : null
      pic.hidden = !url
      if (url) {
        if (picImg.getAttribute('src') !== url) picImg.src = url
        const g = (v!.picture as { grid?: number[] }).grid
        picCap.textContent = Array.isArray(g) && g.length >= 2 ? `the picture that went in \u00B7 ${g[g.length - 2]} x ${g[g.length - 1]} patches` : 'the picture that went in'
      }
    },
    dispose() { disposed = true },
  }
}
