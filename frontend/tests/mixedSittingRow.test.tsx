// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AiActivitySittingDetailBlock from '@/components/lego_blocks/integrations/AiActivitySittingDetailBlock'
import { getChainSessionTranscriptsBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'
import { buildChains, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

vi.mock('@/components/lego_blocks/hooks/units/useChainDigestBlock', () => ({ useChainDigestBlock: () => ({ title: 'Roses', refresh: () => {} }) }))
vi.mock('@/services/lego_blocks/integrations/nativeAiSessionsBlock', () => ({ readNativeAiSessionBetween: async () => '', readNativeAiSession: async () => '' }))
afterEach(cleanup)

const session = (over: Partial<ParsedSession>, hour: number): ParsedSession => ({
  path: `native/claude/-garden/s${hour}.jsonl`, source: 'claude-code', project: 'garden', topic: 'Which roses?', userMsgCount: 1, hadClear: false, mtime: 0,
  startedIso: new Date(2026, 2, 4, hour).toISOString(), endedIso: new Date(2026, 2, 4, hour, 40).toISOString(), sessionId: `s${hour}`, ...over,
})
const read = { source: 'reading-md' as const, path: 'reading-md/garden/Roses.md#1', readingFilePath: 'garden/Roses.md' }

it.each([['first', [read, {}]], ['after', [{}, read]]])('a document read %s hides neither the talk nor the edit of the reading', async (_, both) => {
  const [chain, ...more] = buildChains(both.map((over, i) => session(over, 10 + i)))
  expect(more).toEqual([])
  render(<AiActivitySittingDetailBlock chain={chain} limitShares={new Map()} canPeek={false} canEditManual isOpeningManual={false}
    onTranscript={() => {}} onPeek={() => {}} onNear={() => {}} onEditManual={() => {}} onEditReading={() => {}} />)
  screen.getByRole('button', { name: 'Show entire chain' })
  screen.getByRole('button', { name: 'Edit session' })
  // The document has no transcript, so none is missing
  expect((await getChainSessionTranscriptsBlock(chain)).map(part => part.session.source)).toEqual(['claude-code'])
})
