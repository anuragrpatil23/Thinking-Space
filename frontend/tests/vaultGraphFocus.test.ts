// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { vaultGraphFocusBlock } from '@/components/lego_blocks/units/vaultGraphFocusBlock'
import { linkColourBlock, linkWidthBlock } from '@/components/lego_blocks/units/vaultGraphPaintBlock'
import { bothEndsBlock, graphNeighboursBlock, vaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

const note = (id: string) => ({ id, project: 'p', birthMs: 0 }) as VaultGraphNode
const [a, b, c] = ['a', 'b', 'c'].map(note)
const neighbours = graphNeighboursBlock([{ source: 'a', target: 'b' }, { source: b, target: c }])

function open() {
  const view = vaultGraphViewBlock({ scrubMs: 1, hidden: new Set(), colors: new Map(), isDark: false, playing: false, flashWindowMs: 0, emphasis: { mode: 'none' } })
  const redraw = vi.fn()
  const onSelect = vi.fn()
  return { view, redraw, onSelect, focus: vaultGraphFocusBlock({ view, neighboursOf: id => neighbours.get(id) ?? new Set(), redraw, onSelect, onHover: () => {} }) }
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }) })
afterEach(() => { vi.useRealTimers() })

it('knows a note\'s neighbours whether a link names its ends or holds them', () => {
  expect([...neighbours.get('b')!]).toEqual(['a', 'c'])
  expect(bothEndsBlock({ source: 'a', target: 'b' }, () => true), 'not taken in by the graph yet').toBe(false)
})

it('eases in, eases out, and then asks for no more pictures', () => {
  const { view, focus, redraw } = open()
  focus.hover(a)
  vi.advanceTimersByTime(80)
  expect(view.dimEase).toBeGreaterThan(0)
  expect(view.dimEase).toBeLessThan(1)
  vi.advanceTimersByTime(200)
  expect(view.dimEase).toBe(1)
  focus.hover(null)
  vi.advanceTimersByTime(400)
  expect([view.dimEase, view.focusId]).toEqual([0, null])
  redraw.mockClear()
  vi.advanceTimersByTime(5000)
  expect(redraw).not.toHaveBeenCalled()
})

it('a picked note keeps its neighbourhood when the pointer leaves another, until it is let go', () => {
  const { view, focus, onSelect } = open()
  focus.toggle(a)
  focus.hover(c)
  expect(view.focusId).toBe('c')
  focus.hover(null)
  expect([view.focusId, view.selectedId]).toEqual(['a', 'a'])
  const link = { source: a, target: b }
  expect(linkWidthBlock(view, link)).toBe(1.3)
  const lit = linkColourBlock(view, link)
  focus.toggle(a)
  vi.advanceTimersByTime(400)
  expect(onSelect.mock.calls).toEqual([[a], [null]])
  expect([view.selectedId, view.focusId]).toEqual([null, null])
  expect(linkColourBlock(view, link)).not.toBe(lit)
})

it('ended, it draws nothing more', () => {
  const { focus, redraw } = open()
  focus.hover(a)
  focus.end()
  vi.advanceTimersByTime(1000)
  expect(redraw).not.toHaveBeenCalled()
})
