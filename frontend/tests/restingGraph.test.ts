// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GRAPH_RESTS_AFTER_MS, restingGraphBlock } from '@/components/lego_blocks/units/restingGraphBlock'

// A graph nobody touches asked for a picture at every refresh of the screen.
let runs = false
let shown = true
const graph = { pauseAnimation: () => { runs = false }, resumeAnimation: () => { runs = true } }
const open = () => { const box = document.createElement('div'); return { box, rest: restingGraphBlock(graph, box, () => shown) } }

beforeEach(() => { vi.useFakeTimers(); runs = true; shown = true })
afterEach(() => { vi.useRealTimers() })

it('comes to rest, and moves again for the pointer, the wheel and a change', () => {
  const { box, rest } = open()
  expect(runs).toBe(true)
  vi.advanceTimersByTime(GRAPH_RESTS_AFTER_MS)
  expect(runs).toBe(false)
  for (const wake of [() => box.dispatchEvent(new Event('pointermove')), () => box.dispatchEvent(new Event('wheel')), rest.wake]) {
    wake()
    expect(runs).toBe(true)
    vi.advanceTimersByTime(GRAPH_RESTS_AFTER_MS)
    expect(runs).toBe(false)
  }
})

it('does not rest in the middle of a movement', () => {
  const { box } = open()
  for (let i = 0; i < 5; i++) { vi.advanceTimersByTime(GRAPH_RESTS_AFTER_MS - 100); box.dispatchEvent(new Event('pointermove')) }
  expect(runs).toBe(true)
})

it('hidden, nothing wakes it; ended, it lets go', () => {
  shown = false
  const { box, rest } = open()
  expect(runs).toBe(false)
  rest.wake()
  expect(runs).toBe(false)
  shown = true
  rest.wake()
  expect(runs).toBe(true)
  rest.end()
  box.dispatchEvent(new Event('pointermove'))
  expect(runs).toBe(false)
})
