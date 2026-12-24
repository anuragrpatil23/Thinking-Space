// @vitest-environment jsdom
// A long note is drawn in pieces. What needs all of its words waits for them: a highlight, which is
// found by its words and could be put on the wrong ones, and the place Back returns to.

import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { markHistoryArrivalBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
const marksSaw: string[] = []

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/components/lego_blocks/integrations/ReadingTextMarksBlock', async () => {
  const { useEffect } = await import('react')
  function Marks({ containerRef }: { containerRef: { current: HTMLElement | null } }) {
    useEffect(() => { marksSaw.push(containerRef.current?.textContent ?? '') })
    return null
  }
  return { default: Marks }
})

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const LAST = 'The zebra stands at the end.'
const long = `${Array.from({ length: 60 }, (_, i) => `## Part ${i}\n\n${'the tide turns '.repeat(40)}\n\n`).join('')}${LAST}\n`
const text = () => document.querySelector('[data-markdown-nav-root]')?.textContent ?? ''
const scroller = () => document.querySelector('[data-markdown-nav-root]')!.closest<HTMLElement>('.overflow-y-auto')!
const page = (path: string, active = true) => <MemoryRouter><MarkdownDocumentBlock path={path} active={active} countsAsReading /></MemoryRouter>
const settle = async () => { for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(50) }) }

/** Every place a scroller was put at, and how much of the note stood in it then. */
let put: { top: number; whole: boolean }[] = []
/** Whether the note was ever drawn with only a part of its text. */
let partly = false
const watcher = new MutationObserver(() => { if (text() && !text().includes(LAST)) partly = true })

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.useFakeTimers()
  marksSaw.length = 0
  put = []
  partly = false
  watcher.observe(document.body, { childList: true, subtree: true })
  const tops = new WeakMap<Element, number>()
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(800)
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) { return tops.get(this) ?? 0 })
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, top: number) {
    tops.set(this, top)
    put.push({ top, whole: (this.textContent ?? '').includes(LAST) })
  })
})
afterEach(() => { cleanup(); watcher.disconnect(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

const readDownTo = async (top: number) => {
  scroller().scrollTop = top
  scroller().dispatchEvent(new Event('scroll'))
  await settle()
  put = []
  partly = false
}

it('looks for saved highlights only once all of the text is there', async () => {
  vault = createMemoryVaultFsBlock({ 'a.md': long })
  render(page('a.md'))
  await settle()
  expect(partly).toBe(true)
  expect(screen.getByText(LAST)).toBeTruthy()
  expect(marksSaw.length).toBeGreaterThan(0)
  for (const seen of marksSaw) expect(seen).toContain(LAST)
})

it('Back into a note that was closed goes to the place at once, in the whole text', async () => {
  vault = createMemoryVaultFsBlock({ 'b.md': long })
  const first = render(page('b.md'))
  await settle()
  await readDownTo(5000)
  first.unmount()
  markHistoryArrivalBlock('/thinking-space?file=b.md')
  render(page('b.md'))
  await settle()
  expect(put[0]).toEqual({ top: 5000, whole: true })
  expect(partly).toBe(false)
})

it('so does Back into a note kept in the background, and a click opens it at the top', async () => {
  vault = createMemoryVaultFsBlock({ 'c.md': long })
  const { rerender } = render(page('c.md'))
  await settle()
  await readDownTo(7000)
  rerender(page('c.md', false))
  await settle()
  markHistoryArrivalBlock('/thinking-space?file=c.md')
  rerender(page('c.md'))
  await settle()
  expect(put[0]).toEqual({ top: 7000, whole: true })
  expect(partly).toBe(false)
  await readDownTo(6000)
  rerender(page('c.md', false))
  await settle()
  rerender(page('c.md'))
  await settle()
  expect(put).toEqual([])
  expect(partly).toBe(true)
})

it('so does Back into a kept note too short for pieces', async () => {
  vault = createMemoryVaultFsBlock({ 'd.md': `# Garden\n\n${LAST}\n` })
  const { rerender } = render(page('d.md'))
  await settle()
  await readDownTo(900)
  rerender(page('d.md', false))
  await settle()
  markHistoryArrivalBlock('/thinking-space?file=d.md')
  rerender(page('d.md'))
  await settle()
  expect(put[0]).toEqual({ top: 900, whole: true })
})
