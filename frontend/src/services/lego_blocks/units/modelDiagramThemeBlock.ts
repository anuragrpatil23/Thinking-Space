// Light or dark for a mounted diagram: what the host says, else what the page around it is.
import { modelDiagramElBlock as el } from './modelDiagramDomBlock'

export function createModelDiagramThemeBlock({ root, inApp, theme }: { root: HTMLElement; inApp: boolean; theme: 'light' | 'dark' | undefined }) {
  const doc = root.ownerDocument
  let asked = theme, stop = () => {}
  const systemDark = () => {
    const h = doc.documentElement
    if (h.classList.contains('dark') || h.getAttribute('data-theme') === 'dark') return true
    if (h.getAttribute('data-theme') === 'light' || h.classList.contains('light')) return false
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  // Inside the app the page's real background decides: a light page gets the light drawing whatever the system prefers.
  const hostDark = (): boolean | null => {
    if (!inApp) return null
    const probe = el('span'); probe.style.display = 'none'; probe.style.color = 'hsl(var(--background))'
    root.appendChild(probe)
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(getComputedStyle(probe).color)
    probe.remove()
    return m ? 0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3] < 128 : null
  }
  const apply = () => { root.setAttribute('data-theme', asked ?? ((hostDark() ?? systemDark()) ? 'dark' : 'light')) }
  apply()
  return {
    set(next: 'light' | 'dark' | undefined) { asked = next; apply() },
    /** Follow the page and the system from now on; `onChange` after each change. */
    watch(onChange: () => void) {
      const again = () => { apply(); onChange() }
      const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null
      mq?.addEventListener('change', again)
      const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(again) : null
      mo?.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
      stop = () => { mq?.removeEventListener('change', again); mo?.disconnect() }
    },
    dispose() { stop() },
  }
}
