// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { isFocusNowhereBlock, moveToPartBlock, nameWindowBlock, startAtContentBlock, startAtPageBlock } from '@/components/lego_blocks/units/windowPartsBlock'

const at = () => document.activeElement?.id || document.activeElement?.tagName.toLowerCase()
const focus = (id: string) => document.getElementById(id)!.focus()

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100 } as DOMRect)
  document.body.innerHTML = `
    <header class="ltm-window-part"><button id="menu"></button><button id="tab" aria-current="page"></button></header>
    <aside class="ltm-window-part" data-ltm-nav-region="rail"><a id="home" href="#a"></a><a id="space" href="#b" aria-current="page"></a></aside>
    <main class="ltm-app-main" id="page">
      <div inert><button id="hidden"></button></div>
      <aside class="ltm-window-part"><button id="view"></button></aside>
      <div data-workspace-pane id="pane"><button id="first"></button><button id="second"></button></div>
    </main>`
})

it('F6 goes round the parts and comes back to where each was left', () => {
  focus('second')
  const seen = [1, 2, 3, 4].map(() => { moveToPartBlock(1); return at() })
  expect(seen).toEqual(['tab', 'space', 'view', 'second'])
  moveToPartBlock(-1)
  expect(at()).toBe('view')
})

it('from the start of a page F6 goes into it, past its side menu', () => {
  startAtPageBlock()
  expect(at()).toBe('page')
  expect(isFocusNowhereBlock()).toBe(true)
  moveToPartBlock(1)
  expect(at()).toBe('first')
})

it('a page that opens takes the focus from the rail, not from its own field or the tab strip', () => {
  focus('space'); startAtPageBlock()
  expect(at()).toBe('page')
  for (const id of ['tab', 'first']) { focus(id); startAtPageBlock(); expect(at()).toBe(id) }
})

it('what was asked for by name starts beside the side menu, and is called by the page’s name', () => {
  nameWindowBlock('Garden plan')
  startAtContentBlock()
  expect(at()).toBe('pane')
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Garden plan')
  expect(document.title.startsWith('Garden plan')).toBe(true)
})

it('only one place is where to start from, so none keeps the name of what was open before', () => {
  startAtPageBlock()
  startAtContentBlock()
  nameWindowBlock('Garden note')
  expect([...document.querySelectorAll('[data-focus-start]')].map(place => [place.id, place.getAttribute('aria-label')])).toEqual([['pane', 'Garden note']])
  expect(at()).toBe('pane')
})

it('the mouse finds the page as it was: a press leaves nothing that can take the focus', () => {
  startAtPageBlock()
  window.dispatchEvent(new Event('pointerdown'))
  expect(at()).toBe('body')
  expect(document.getElementById('page')!.hasAttribute('tabindex')).toBe(false)
})

it('on a touch screen only for someone who moves with a keyboard', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  focus('space'); startAtPageBlock()
  expect(at()).toBe('space')
  document.documentElement.setAttribute('data-keyboard-nav', '')
  startAtPageBlock()
  expect(at()).toBe('page')
  document.documentElement.removeAttribute('data-keyboard-nav')
  vi.unstubAllGlobals()
})

it('a dialog keeps the focus', () => {
  document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-modal="true"><button id="ok"></button></div>')
  focus('ok')
  expect(moveToPartBlock(1)).toBe(false)
  expect(at()).toBe('ok')
})
