// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock } from '@/kit/UIKit'
import { revealTableCellBlock } from '@/services/lego_blocks/units/tablePlaceBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))

// jsdom lays nothing out: a page 700 high, the bar 36, the headings 38, the table 1000, scrolled by `gone`.
const page = { height: 700, gone: 0 }
const box = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 500, width: 500, x: 0, y: top, toJSON: () => null })
const real = {
  height: Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!,
  offset: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!,
}
beforeEach(() => {
  Object.assign(page, { height: 700, gone: 0 })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get() { return this.id === 'page' ? page.height : 0 } })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() {
    return this.tagName === 'THEAD' ? 38 : this.classList.contains('ltm-table-top') ? 36 : this.classList.contains('ltm-table-fades') ? 1000 : 0
  } })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.id === 'page') return box(0, page.height)
    if (this.tagName === 'THEAD') return box(36 - page.gone, 38)
    if (this.classList.contains('ltm-table-whole')) return box(-page.gone, 1036)
    if (this.classList.contains('ltm-table-fades')) return box(36 - page.gone, 1000)
    return box(0, 0)
  })
})
afterEach(() => {
  cleanup(); localStorage.clear(); layoutOf.isPhone = false
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  Object.defineProperty(Element.prototype, 'clientHeight', real.height)
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', real.offset)
})

const PLANTS = Array.from({ length: 14 }, (_, at) => ({ id: `plant ${at}`, kg: at }))
const show = (extra = {}) => render(
  <div id="page" style={{ overflowY: 'auto' }}>
    <DataTableBlock rows={PLANTS} columns={[{ key: 'id', header: 'Plant' }, { key: 'kg', header: 'Harvest' }]} rowKey={plant => plant.id} {...extra} />
  </div>,
)
const whole = () => document.querySelector<HTMLElement>('.ltm-table-whole')!
const stays = () => whole().hasAttribute('data-bar-stays')

describe('the bar over a table, while the page scrolls', () => {
  it('stays with the headings, as far as the last of the rows', () => {
    show()
    expect(stays()).toBe(true)
    expect(whole().style.getPropertyValue('--table-bar-height')).toBe('36px')
    // The table's 1000 without the headings, which stand under it.
    expect(whole().style.getPropertyValue('--table-bar-room')).toBe('962px')
  })

  it('does not where it would take more than a fifth of a low window', () => {
    page.height = 360
    show()
    expect(stays()).toBe(false)
  })

  it.each([['with a height of its own', { maxHeight: 300 }], ['that fills its place', { maxHeight: 'fill' }], ['with no card', { bare: true, tools: true }], ['in a text', { inText: true, tools: true }], ['that scrolls in its parent', { scrollsInParent: true, tools: true }]])('does not over a table %s', (_, extra) => {
    show(extra)
    expect(stays()).toBe(false)
  })

  it('does not on a phone', () => {
    layoutOf.isPhone = true
    show({ phone: 'table', tools: true })
    expect(stays()).toBe(false)
  })

  it('is moved by hand where the browser cannot, under the small title of the page', () => {
    show()
    const scroller = document.getElementById('page')!
    scroller.style.scrollPaddingTop = '44px'
    page.gone = 100
    fireEvent.scroll(scroller)
    expect(whole().hasAttribute('data-bar-held')).toBe(true)
    expect(whole().style.getPropertyValue('--table-bar-gone')).toBe('144px')
    page.gone = -60
    fireEvent.scroll(scroller)
    expect(whole().hasAttribute('data-bar-held')).toBe(false)
  })

  it('leaves room for itself and the small title when the keyboard brings a cell into view', () => {
    const scroller = document.createElement('div')
    scroller.id = 'page'
    Object.assign(scroller.style, { overflowY: 'auto', scrollPaddingTop: '44px' })
    Object.defineProperty(scroller, 'scrollHeight', { value: 2000 })
    scroller.innerHTML = '<div style="--table-bar-over: 36px"><table><thead><tr><th></th></tr></thead><tbody><tr data-line="0"><td></td></tr></tbody></table></div>'
    document.body.append(scroller)
    scroller.scrollTop = 500
    revealTableCellBlock({ box: scroller.firstElementChild as HTMLElement, body: scroller.querySelector('tbody'), head: scroller.querySelector('thead'), scrollsDown: false, line: 0, column: 0, pins: 0, lineHeight: 40 })
    // The row stands at the very top: down by the title, the bar and the headings.
    expect(scroller.scrollTop).toBe(500 - 44 - 36 - 38)
    scroller.remove()
  })
})
