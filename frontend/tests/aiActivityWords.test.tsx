// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import AiActivityDayTokensBlock from '@/components/lego_blocks/units/AiActivityDayTokensBlock'
import AiActivityPeriodTableBlock from '@/components/lego_blocks/units/AiActivityPeriodTableBlock'
import AiActivitySourceChipBlock from '@/components/lego_blocks/units/AiActivitySourceChipBlock'
import { chainsMarkdownBlock, dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import { aggregateChainsByPeriodBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

// The words of AI activity are a reader's, not the builder's. The exact word may stand in a tooltip.

const BUILDERS = /\bchains?\b|rules based|\bfresh\b|\bcached\b|at list(?! prices)|\bmsgs\b/i
const session = { path: 'native/claude/a.jsonl', source: 'claude-code', project: 'Garden', topic: 'Beds', userMsgCount: 2, model: 'claude-opus-4-5', startedIso: '2026-01-02T10:00:00Z', endedIso: '2026-01-02T10:30:00Z', activeDurationMs: 1_800_000, tokens: { input: 1000, output: 200, cacheRead: 5000, cacheCreation: 0 } }
const chains = [{ key: 'a', project: 'Garden', source: 'claude-code', topic: 'Beds', msgCount: 2, startedIso: session.startedIso, endedIso: session.endedIso, activeDurationMs: 1_800_000, sessions: [session] }] as unknown as ActivityChain[]

afterEach(cleanup)

it('says pieces of work, new and reused, and who wrote a title', () => {
  const rows = aggregateChainsByPeriodBlock(chains, 'week')
  const { container } = render(
    <>
      <AiActivityPeriodTableBlock chains={chains} rows={rows} granularity="week" currentPeriodKey="" filterProject={null} isDark={false} expandedKey={rows[0].key} onExpand={() => {}} onCopied={() => {}} />
      <AiActivityDayTokensBlock totals={dayTokensBlock(chains)} chainCount={3} folded={false} />
      <AiActivitySourceChipBlock generator="rule-based" />
    </>,
  )
  const shown = `${container.textContent} ${chainsMarkdownBlock('Friday', undefined, chains)}`
  expect(shown).toContain('1 piece of work')
  expect(shown).toContain('across 1 of 3 pieces of work')
  expect(shown).toContain('Not written by AI')
  expect(shown).not.toMatch(BUILDERS)
  // What is counted here is a sitting: a session is cut into several of them
  expect(shown).toContain('Sittings')
  expect(shown).not.toMatch(/\bsessions?\b/i)
})
