// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startHoverNamesBlock } from '@/components/lego_blocks/units/hoverNamesBlock'

let stop = () => {}
beforeEach(() => { stop = startHoverNamesBlock() })
afterEach(() => { stop(); document.body.innerHTML = '' })

const cut = (element: HTMLElement, by = 40) => {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: 100 + by })
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: 100 })
}
const show = (html: string) => { document.body.innerHTML = html; return document.body.querySelector<HTMLElement>('[data-it]')! }
const hover = (element: Element) => element.dispatchEvent(new Event('pointerover', { bubbles: true }))
const LINE = 'overflow: hidden; text-overflow: ellipsis'

describe('the full words on hover', () => {
  it('shows a name that is cut, and follows it when it changes', () => {
    const name = show(`<button><span data-it style="${LINE}">A very long name</span></button>`)
    cut(name); hover(name)
    expect(name.title).toBe('A very long name')
    name.textContent = 'Another long name'; hover(name)
    expect(name.title).toBe('Another long name')
  })

  it('says nothing about a name that fits', () => {
    const name = show(`<span data-it style="${LINE}">Short</span>`)
    cut(name, 0); hover(name)
    expect(name.title).toBe('')
  })

  it('names a control that is only an icon', () => {
    const icon = show('<button aria-label="Fold Garden"><svg data-it></svg></button>')
    hover(icon)
    expect(document.querySelector('button')!.title).toBe('Fold Garden')
  })

  it('leaves alone what a screen says itself, a tooltip, and text being written', () => {
    const own = show(`<div title="16 of 30 read"><span data-it style="${LINE}">16 of</span></div>`)
    cut(own); hover(own)
    expect(own.title).toBe('')
    const trigger = show('<button data-it data-state="closed" aria-label="Edit file"><svg></svg></button>')
    hover(trigger)
    expect(trigger.title).toBe('')
    const written = show(`<div contenteditable="true"><p data-it style="${LINE}">Being written</p></div>`)
    cut(written.parentElement!); hover(written)
    expect(document.querySelector('[title]')).toBeNull()
  })
})
