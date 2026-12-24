// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import TranscriptViewBlock from '@/components/lego_blocks/units/TranscriptViewBlock'
import type { TranscriptItemBlock, TranscriptSummaryBlock, TranscriptToolBlock } from '@/services/lego_blocks/units/parseTranscriptEventsBlock'
import { TX_JUMP_EVENT } from '@/services/lego_blocks/units/transcriptRowsBlock'

// A session's transcript: tools fold into a line, and a jump or a search opens the line that holds its target.

const T = 1_790_000_000_000
const tool = (over: Partial<TranscriptToolBlock>): TranscriptItemBlock => ({ kind: 'tool', ts: T, tool: { id: over.target ?? 't', name: 'Bash', target: 'ls', verb: 'run', ...over } })
const items: TranscriptItemBlock[] = [
  { kind: 'user', ts: T, segments: [{ kind: 'text', text: 'Plant the garden' }, { kind: 'paste', paste: { n: 1, lines: 2, body: 'rose\ntulip' } }] },
  { kind: 'assistant', ts: T, text: 'I will **dig** first.' },
  tool({ target: 'beds.md', name: 'Read', verb: 'read', file: 'beds.md' }),
  tool({ target: 'dig --deep', isError: true, result: 'too stony' }),
  tool({ target: 'plan.md', name: 'Edit', verb: 'edit', file: 'plan.md', abs: '/v/plan.md', added: 2, removed: 1, diff: ['@@', '-a', '+b', '+c'] }),
  { kind: 'command', ts: T, name: '/clear', args: 'now' },
  { kind: 'compacted', ts: T },
  { kind: 'peer', ts: T + 3_600_000, from: 'w-tides', text: 'The tide is in', notice: false },
]
const summary: TranscriptSummaryBlock = {
  files: [{ path: 'plan.md', abs: '/v/plan.md', added: 2, removed: 1, items: [4] }], usage: {}, prompts: 1, toolCalls: 3, commands: 1, errors: 1,
} as unknown as TranscriptSummaryBlock

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

it('folds the tools, opens and closes the line', () => {
  render(<TranscriptViewBlock items={items} summary={summary} idPrefix="a" />)
  expect(screen.getByText('1h later')).toBeTruthy()
  fireEvent.click(screen.getByText(/Read 1 file, ran 1 command/))
  expect(screen.getByText('too stony', { exact: false })).toBeTruthy()
  fireEvent.click(screen.getByText('▾ collapse'))
  expect(screen.queryByText('too stony', { exact: false })).toBeNull()
})

it('a jump opens the line, scrolls there and lights the row for a moment', () => {
  const { container } = render(<TranscriptViewBlock items={items} summary={summary} idPrefix="a" />)
  act(() => { window.dispatchEvent(new CustomEvent(TX_JUMP_EVENT, { detail: { prefix: 'b', index: 3 } })) })
  expect(document.getElementById('a-3')).toBeNull()
  act(() => { window.dispatchEvent(new CustomEvent(TX_JUMP_EVENT, { detail: { prefix: 'a', index: 3 } })) })
  act(() => { vi.advanceTimersByTime(50) })
  expect(document.getElementById('a-3')).toBeTruthy()
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
  expect(container.innerHTML).toContain('bg-warning-vivid/20')
  act(() => { vi.advanceTimersByTime(1600) })
  expect(container.innerHTML).not.toContain('bg-warning-vivid/20')
})

it('a search marks what it found and opens its line and its pasted text', () => {
  const { container } = render(<TranscriptViewBlock items={items} summary={summary} idPrefix="a" query="stony" />)
  expect(screen.getByText('too stony', { exact: false })).toBeTruthy()
  expect(screen.queryByText('▾ collapse')).toBeNull()
  expect(container.querySelectorAll('[data-tx-hit]').length).toBe(1)
  cleanup()
  render(<TranscriptViewBlock items={items} summary={summary} idPrefix="a" query="tulip" />)
  expect(screen.getByText(/rose/)).toBeTruthy()
})
