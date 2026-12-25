// @vitest-environment jsdom
// "What you worked on", from made-up raw transcripts to the figures on the page: no part is larger than what it is a
// part of, and each time is counted by one rule. The days hold what real ones do: sessions at the same time, one
// over midnight and one after it, one in no project, a sub-agent inside a session, a break inside a sitting's chain.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const activity = vi.hoisted(() => ({ chains: [] as unknown[], todayIso: '' }))
const runContract = vi.hoisted(() => vi.fn())
const stored = vi.hoisted(() => new Map<string, object>())
vi.mock('@/components/lego_blocks/hooks/shared/useAiActivityBlock', () => ({ useAiActivityBlock: () => ({ ...activity, loading: false, error: null, refresh: () => undefined }) }))
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract }))
vi.mock('@/services/orchestrators/aiActivityChainDigestOrch', () => ({ ensureChainDigestOrch: async () => null }))
vi.mock('@/services/lego_blocks/integrations/powerStateBlock', () => ({ heavyBackgroundWorkAllowedBlock: async () => ({ allowed: true }) }))
vi.mock('@/services/lego_blocks/integrations/aiActivityRangeSummaryStoreBlock', () => ({
  getProjectRangeSummaryBlock: async (project: string) => stored.get(project) ?? null,
  putProjectRangeSummaryBlock: async (record: { projectId: string }) => { stored.set(record.projectId, record) },
}))
import ThisWeekDigestBlock from '@/components/lego_blocks/integrations/ThisWeekDigestBlock'
import { buildFallbackBodyBlock } from '@/services/lego_blocks/units/aiActivityRangeSummaryBlock'
import { buildChains, inheritUnknownSessions, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { foldSubagentRowsBlock } from '@/services/lego_blocks/units/aiActivitySubagentRowsBlock'
import { parseNativeAiSession } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { rangeSummaryContract } from '@/services/lego_blocks/units/intelligence/contracts/rangeSummaryContractBlock'
import { setAiActivityRangeSummaryProvider } from '@/services/lego_blocks/units/storageKeyBlock'
import { setWakingTimesBlock, wakingDayBlock, wakingTimesBlock, writingSpansBlock } from '@/services/lego_blocks/units/wakingDayBlock'

let made = 0
/** One transcript: a word every five minutes from one local time to another. Without a folder it has no project. */
function transcript(topic: string, folder: string | null, from: string, to: string, inside: string | null = null): ParsedSession[] {
  const id = inside ?? `${String(made += 1).padStart(8, '0')}-1111-4111-8111-111111111111`
  const lines: string[] = []
  const [start, end] = [new Date(from).getTime(), new Date(to).getTime()]
  for (let at = start; at <= end; at += 300_000) {
    const user = (at - start) % 600_000 === 0 && at !== end
    lines.push(JSON.stringify({
      type: user ? 'user' : 'assistant', sessionId: id, ...(folder && { cwd: folder }), timestamp: new Date(at).toISOString(), uuid: `${topic}-${at}`, requestId: `r-${topic}-${at}`,
      ...(inside && { isSidechain: true }),
      message: user ? { content: topic } : { model: 'claude-opus-5', content: [], usage: { input_tokens: 1, output_tokens: 1 } },
    }))
  }
  return parseNativeAiSession({ source: 'claude', relPath: inside ? `x/${id}/subagents/agent-a.jsonl` : `x/${id}.jsonl`, mtime: 1, text: lines.join('\n') })
}

/** What the app does with them on the way to the page. */
function load(rows: ParsedSession[], now: string) {
  const sessions = foldSubagentRowsBlock(rows)
  setWakingTimesBlock(wakingTimesBlock(writingSpansBlock(sessions)))
  vi.setSystemTime(new Date(now))
  activity.todayIso = wakingDayBlock(new Date(now))
  activity.chains = buildChains(inheritUnknownSessions(sessions).filter(session => session.actor !== 'agent'))
}

/** Friday, Jun 12, from waking at nine until after midnight; and the Sunday before, whose night reaches into Monday. */
function aWeek(): ParsedSession[] {
  const beds = transcript('Beds', '/w/garden', '2026-06-12T09:00', '2026-06-12T09:30')
  return [
    ...transcript('Sunday', '/w/garden', '2026-06-07T09:00', '2026-06-07T09:30'), ...transcript('Sunday', '/w/garden', '2026-06-07T20:00', '2026-06-07T21:00'),
    ...transcript('Sunday night', '/w/garden', '2026-06-08T00:30', '2026-06-08T01:30'),
    ...beds,
    ...transcript('Beds', '/w/garden', '2026-06-12T10:10', '2026-06-12T10:50'), // the break before it is nobody's time
    ...transcript('Paths', '/w/garden', '2026-06-12T10:20', '2026-06-12T10:50'), // at the same time as the one above
    ...transcript('Look around', '/w/garden', '2026-06-12T09:05', '2026-06-12T13:00', beds[0].sessionId), // its sub-agent
    ...transcript('Owls', '/w/owls', '2026-06-12T10:30', '2026-06-12T11:00'), // and another project meanwhile
    ...transcript('Where was this', null, '2026-06-12T14:00', '2026-06-12T14:20'),
    ...transcript('Pond', '/w/garden', '2026-06-12T18:50', '2026-06-12T19:00'),
    ...transcript('Pond', '/w/garden', '2026-06-12T23:40', '2026-06-13T00:20'),
    ...transcript('Fence', '/w/garden', '2026-06-13T00:30', '2026-06-13T00:50'),
  ]
}

const minutesOf = (words: string) => { const [, h, m] = /^(?:(\d+)h)? ?(?:(\d+)m)?$/.exec(words)!; return Number(h ?? 0) * 60 + Number(m ?? 0) }
/** The times in a piece of the page, in minutes, in the order they stand. */
const times = (element: HTMLElement) => within(element).queryAllByText(/^\d+h$|^(\d+h )?\d+m$/).map(one => minutesOf(one.textContent!))
const row = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  localStorage.clear()
  stored.clear()
  runContract.mockReset().mockImplementation(async () => ({ ok: false }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); setWakingTimesBlock([]) })

describe('What you worked on', () => {
  it('counts each project and its lines by one rule, and all of the day until the person sleeps', async () => {
    load(aWeek(), '2026-06-13T00:52')
    render(<ThisWeekDigestBlock />)
    await waitFor(() => expect(screen.getByText('Paths')).toBeTruthy())
    const [garden, ...lines] = times(row(/Garden/i))
    // 30 + 40, then 10 + 40 + 20: the break, the sub-agent and the session beside another add nothing.
    expect(garden).toBe(140)
    expect(lines).toEqual([70, 70, 30])
    expect(Math.max(...lines)).toBeLessThanOrEqual(garden)
    expect(times(row(/Owls/i))).toEqual([50, 30, 20]) // with the one of no project, the nearest in time
    // The week is Friday alone: Sunday's night is Sunday's, though the clock said Monday.
    expect(screen.queryByText('Sunday night')).toBeNull()
    // One week: its time stands once, on its own line.
    expect(screen.getAllByText('2h 50m')).toHaveLength(1)
    // The squares hold what the line says.
    expect(within(row(/Garden/i)).getByTitle('Jun 12 · 2h 20m')).toBeTruthy()
  })

  it('gives a line its share of the project, as a project has its share of the week, and says why they can add up to more', async () => {
    load(aWeek(), '2026-06-13T00:52')
    render(<ThisWeekDigestBlock />)
    await waitFor(() => expect(screen.getByText('Paths')).toBeTruthy())
    expect(within(row(/Garden/i)).getAllByText(/%$/).map(one => one.textContent)).toEqual(['82%', '50%', '50%', '21%'])
    expect(screen.getByText(/at the same time/)).toBeTruthy()
    cleanup()
    load(transcript('Beds', '/w/garden', '2026-06-12T09:00', '2026-06-12T09:30'), '2026-06-12T09:40')
    render(<ThisWeekDigestBlock />)
    await waitFor(() => expect(screen.getByText('Beds')).toBeTruthy())
    expect(screen.queryByText(/at the same time/)).toBeNull()
  })

  it('gives a theme of the summary the time of its sessions, by that rule too', async () => {
    setAiActivityRangeSummaryProvider('local')
    runContract.mockImplementation(async (contract: { id: string }, input: { chains: Array<{ shortKey: string; title: string }>; arcs: Array<{ themeLabel: string; totalDuration: string }> }) => {
      if (contract.id === 'range-summary-label') return { ok: true, value: { themes: ['Growing', 'Water'], assignments: Object.fromEntries(input.chains.map(({ shortKey, title }) => [shortKey, /Beds|Paths/.test(title) ? 1 : 2])) } }
      return { ok: true, model: 'm', value: { body: input.arcs.map((arc, i) => `${i + 1}. **${arc.themeLabel}** — 2 sessions on Jun 12, **~${arc.totalDuration}**. Dug.`).join('\n') } }
    })
    load(aWeek(), '2026-06-13T01:40')
    render(<ThisWeekDigestBlock />)
    await waitFor(() => expect(within(row(/Garden/i)).getByText('Growing')).toBeTruthy())
    // From first to last, and one after the other, Growing was 2h 20m: as long as all of the garden.
    expect(within(row(/Garden/i)).getAllByText(/~/).map(one => one.textContent)).toEqual(['2 sessions on Jun 12, ~1h 10m', '2 sessions on Jun 12, ~1h 10m'])
    // One kept from before does not say a time that may be wrong by now.
    for (const [project, record] of stored) stored.set(project, { ...record, contentFingerprint: 'of another day' })
    cleanup()
    render(<ThisWeekDigestBlock />)
    await waitFor(() => expect(within(row(/Garden/i)).getAllByText('2 sessions on Jun 12')).toHaveLength(2))
    expect(within(row(/Garden/i)).queryByText(/~/)).toBeNull()
  })

  it('says who wrote the summaries only where there are some', () => {
    activity.chains = []
    render(<ThisWeekDigestBlock />)
    expect(screen.getByText('No AI activity yet this week.')).toBeTruthy()
    expect(screen.queryByText('Not written by AI')).toBeNull()
  })

  it('says the days of a list made without AI as the rest of the page does', () => {
    const chain = (title: string, date: string) => ({ chainKey: title, title, date, msgCount: 1, spans: [[0, 1_200_000]] as Array<[number, number]> })
    vi.setSystemTime(new Date('2026-06-13T10:00'))
    expect(buildFallbackBodyBlock([chain('Beds', '2026-06-11'), chain('Beds', '2026-06-12'), chain('Paths', '2026-06-12')] as never).summary.split('\n').map(line => line.split(' — ')[1].split(',')[0])).toEqual(['Jun 11 → Jun 12', 'Jun 12'])
  })

  it('reckons the time of a theme Claude wrote from the sessions it names, not from the model\'s sum', () => {
    const span = (from: number, to: number): [number, number] => [from * 60_000, to * 60_000]
    const chain = (title: string, date: string, ...spans: Array<[number, number]>) => ({ chainKey: title, title, date, startedIso: '2026-06-12T09:00:00Z', endedIso: '2026-06-12T12:00:00Z', summary: '', msgCount: 1, spans })
    const input = { projectId: 'garden', rangeStartDate: '2026-06-08', rangeEndDate: '2026-06-12', chains: [chain('Small', '2026-06-11', span(0, 20)), chain('Beds', '2026-06-12', span(100, 130), span(170, 210)), chain('Paths', '2026-06-12', span(180, 210))] }
    const body = (raw: string) => rangeSummaryContract.finalize(raw, input)!.value.body
    // The longest is S1: beds, paths, small.
    expect(body('1. **Growing** — [S1, S2]. Dug.\n2. **Rest** — [S3]. Swept.\n3. **~2 bug fixes**: a gate.')).toBe(
      '1. **Growing** — 2 sessions on Jun 12, **~1h 10m**. Dug.\n2. **Rest** — 1 session on Jun 11, **~20m**. Swept.\n3. **~2 bug fixes**: a gate.')
    // A session is in one theme only, and a time the model made up is left out.
    expect(body('1. **Growing** — [S1, S3]. Dug.\n2. **More** — [S1, S9]. Dug.\n3. **Own** — 3 sessions, **~9h 5m**. Dug.')).toBe(
      '1. **Growing** — 2 sessions across Jun 11 → Jun 12, **~1h 30m**. Dug.\n2. **More** — Dug.\n3. **Own** — 3 sessions. Dug.')
  })
})
