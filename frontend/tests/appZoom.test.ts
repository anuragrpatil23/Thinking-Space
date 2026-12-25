// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startAppZoomBlock } from '@/services/lego_blocks/units/appZoomBlock'

const KEY = 'ltm-app-zoom'
let level: number
let sets: number[]
let stop: AbortController

beforeEach(() => {
  localStorage.clear()
  level = 0
  sets = []
  // Each start is a window of its own: its listeners go with it
  stop = new AbortController()
  const add = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, heard: EventListenerOrEventListenerObject) => add(type, heard, { signal: stop.signal }))
  vi.stubGlobal('electronAPI', { appZoomGet: () => level, appZoomSet: (next: number) => { sets.push(next); level = next } })
})
afterEach(() => { stop.abort(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('remembers what ⌘+ or the menu made it, and opens with it', () => {
  startAppZoomBlock()
  expect(sets).toEqual([])
  level = 1.5
  window.dispatchEvent(new Event('resize'))
  expect(localStorage.getItem(KEY)).toBe('1.5')
  // The next start
  level = 0
  startAppZoomBlock()
  expect(level).toBe(1.5)
})

it('goes along with another window, and says nothing back', () => {
  startAppZoomBlock()
  localStorage.setItem(KEY, '-0.5')
  const write = vi.spyOn(Storage.prototype, 'setItem')
  window.dispatchEvent(new StorageEvent('storage', { key: KEY }))
  window.dispatchEvent(new Event('resize'))
  expect(level).toBe(-0.5)
  expect(write).not.toHaveBeenCalled()
})

it('leaves the window alone for a value that is no number, and where there is no zoom', () => {
  localStorage.setItem(KEY, 'large')
  startAppZoomBlock()
  expect(sets).toEqual([])
  vi.stubGlobal('electronAPI', undefined)
  expect(startAppZoomBlock).not.toThrow()
})
