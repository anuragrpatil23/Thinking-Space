// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import TranscriptSessionBlock from '@/components/lego_blocks/units/TranscriptSessionBlock'
import type { ChainSessionTranscriptBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

// A talk that comes as plain text (an exported chat) is searched like any other.

const part = {
  index: 1, status: 'ok',
  markdown: '## You\n\nWhen do I plant **Tulips**?\n\n## Chat\n\nIn autumn.\n\n- tulips deep\n- roses shallow\n',
  session: { path: 'chats/garden.md', topic: 'Garden', userMsgCount: 1, startedIso: '2026-01-02T10:00:00Z', endedIso: '2026-01-02T10:05:00Z' },
} as unknown as ChainSessionTranscriptBlock
const opener = { resolve: () => null, open: () => {} }

afterEach(cleanup)

it('marks each paragraph and list that holds the word, and nothing without a search', () => {
  const { container, rerender } = render(<TranscriptSessionBlock part={part} query="tulips" opener={opener} />)
  const hits = () => [...container.querySelectorAll('[data-tx-hit]')].map(el => el.tagName)
  expect(hits()).toEqual(['P', 'UL'])
  rerender(<TranscriptSessionBlock part={part} query="oak" opener={opener} />)
  expect(hits()).toEqual([])
  rerender(<TranscriptSessionBlock part={part} query="" opener={opener} />)
  expect(hits()).toEqual([])
})
