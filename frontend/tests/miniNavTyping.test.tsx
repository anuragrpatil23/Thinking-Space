// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import MarkdownMiniNavBlock from '@/components/lego_blocks/integrations/MarkdownMiniNavBlock'

// The rail of headings beside a note measures every heading of it. At each key press that made
// typing in a long note heavy on a slow computer (2026-12-23): it waits for a pause.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

it('measures no heading while someone types, and all of them once they pause', async () => {
  const note = document.createElement('div')
  note.innerHTML = Array.from({ length: 50 }, (_, i) => `<h2>Part ${i}</h2><p>words</p>`).join('')
  document.body.append(note)
  let measured = 0
  for (const heading of note.querySelectorAll('h2')) heading.getBoundingClientRect = () => { measured++; return new DOMRect(0, 0, 1, 1) }
  const text = (typed: string) => `## Part 0\n\nwords${typed}`
  const { rerender } = render(<MarkdownMiniNavBlock content={text('')} container={note} />)
  act(() => { vi.advanceTimersByTime(1000) })
  expect(measured).toBeGreaterThanOrEqual(50) // the note as it opened
  measured = 0
  for (let key = 1; key <= 20; key++) {
    note.querySelector('p')!.textContent = `words${'x'.repeat(key)}`
    rerender(<MarkdownMiniNavBlock content={text('x'.repeat(key))} container={note} />)
    await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(90) })
  }
  expect(measured).toBe(0)
  act(() => { vi.advanceTimersByTime(1000) })
  expect(measured).toBeGreaterThanOrEqual(50)
  expect(measured).toBeLessThanOrEqual(150)
})
