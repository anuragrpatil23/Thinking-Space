// The full words on hover, for the whole app: a name that is cut off ("A very long na…") shows all of it,
// and a control that is only an icon says its name. One listener does it, so that no screen has to, and a
// new one has it from the start. A `title` a screen wrote itself, and a tooltip (`tooltip.tsx`), stay.

/** The titles written here, so that they are written again when the words change. */
const ours = new WeakMap<Element, string>()

const isCut = (element: HTMLElement): boolean => {
  const isWider = element.scrollWidth > element.clientWidth + 1
  const isTaller = element.scrollHeight > element.clientHeight + 2
  if (!isWider && !isTaller) return false
  const style = getComputedStyle(element)
  return (isWider && style.textOverflow === 'ellipsis')
    || (isTaller && Number.parseInt(style.getPropertyValue('-webkit-line-clamp'), 10) > 0)
}

const words = (element: HTMLElement): string => (element.innerText ?? element.textContent ?? '').replace(/\s+/g, ' ').trim()

/** What to say about the thing under the pointer: the element to say it on, and the words. */
function nameUnder(target: Element): { element: HTMLElement; text: string } | null {
  let element: Element | null = target
  for (let step = 0; element && step < 6; step += 1, element = element.parentElement) {
    // Text being written, and a page of somebody else's, are not names.
    if (element.matches('[contenteditable="true"], input, textarea, select, iframe')) return null
    if (element instanceof HTMLElement) {
      if (element.title && ours.get(element) !== element.title) return null
      if (isCut(element)) return { element, text: words(element) }
      if (element.matches('button, a, [role="button"]')) {
        const name = element.getAttribute('aria-label')
        // A tooltip's trigger has `data-state`: it says its name already.
        return name && !words(element) && !element.closest('[data-state]') ? { element, text: name } : null
      }
    }
  }
  return null
}

function sayName(event: Event): void {
  if (!(event.target instanceof Element)) return
  const found = nameUnder(event.target)
  if (!found || !found.text || found.element.closest('[title]') && !ours.has(found.element)) return
  if (found.element.title === found.text) return
  found.element.title = found.text
  ours.set(found.element, found.text)
}

/** Called once, when the app starts (main.tsx). Nothing happens on a touch screen, which has no hover. */
export function startHoverNamesBlock(root: Document = document): () => void {
  if (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches) return () => {}
  root.addEventListener('pointerover', sayName, { passive: true })
  return () => root.removeEventListener('pointerover', sayName)
}
