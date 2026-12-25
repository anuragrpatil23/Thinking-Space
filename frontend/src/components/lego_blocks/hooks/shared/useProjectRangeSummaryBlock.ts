import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { isRangeSettledBlock, isSettledBlock } from '@/services/lego_blocks/units/aiActivityLivenessBlock'
import type { RangeSummaryDigestInput } from '@/services/orchestrators/aiActivityRangeSummaryOrch'
import type { AiActivityRangeSummaryProvider } from '@/services/lego_blocks/units/storageKeyBlock'
import type { ProjectRangeSummary } from '@/services/lego_blocks/units/aiActivityRangeSummaryBlock'
import { workedSpansBlock } from '@/services/lego_blocks/units/workedSpansBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

// Load-or-generate the range summary for one project over one date range.
// Extracted from AiActivityRangeSummaryBlock (2026-10-16) so the This Week
// project rows can read the summary's themes for their collapsed line, not
// only render its body.

// All that writes a summary (what is asked, of whom, the queue) comes with the first one shown: Home is the first
// screen, and an iPhone's has no summary on it.
const digests = () => import('@/services/orchestrators/aiActivityChainDigestOrch')
const summaries = () => import('@/services/orchestrators/aiActivityRangeSummaryOrch')

export interface UseProjectRangeSummaryArgs {
  projectId: string
  projectLabel?: string
  /** Inclusive local-date bounds of the range being summarized. */
  rangeStartDate: string
  rangeEndDate: string
  /** Chains in the range (already filtered by project). Order-agnostic. */
  chains: ActivityChain[]
}

export interface UseProjectRangeSummaryResult {
  summary: ProjectRangeSummary | null
  loading: boolean
  error: string | null
  run: (refresh: boolean, providerOverride?: AiActivityRangeSummaryProvider) => Promise<void>
}

/**
 * What a summary is made from. Digests first, and we wait for them: read only if there, the narration jumped the queue
 * and summarised a range from titles alone while the digests it needed waited behind it.
 *
 * Newest first, all the way through. The queue is FIFO, so enqueue order is run order: the days just worked on come
 * before six months of backlog. The model sees the same order. Fingerprints sort their own input.
 */
const digestedChains = async (chains: ActivityChain[], { ensureChainDigestOrch }: Awaited<ReturnType<typeof digests>>): Promise<RangeSummaryDigestInput[]> => Promise.all(
  [...chains].sort((a, b) => Date.parse(b.startedIso) - Date.parse(a.startedIso)).map(async (chain) => {
    const digest = (await ensureChainDigestOrch(chain).catch(() => null))?.digest ?? null
    return {
      chainKey: chain.key,
      // Live chains are pinned out of the fingerprints, so the session you are working in does not
      // regenerate this summary on every message.
      settled: isSettledBlock(chain.endedIso ?? chain.startedIso),
      date: wakingDayBlock(chain.startedIso),
      startedIso: chain.startedIso,
      endedIso: chain.endedIso,
      title: digest?.title || chain.topic || '(untitled chain)',
      summary: digest?.summary ?? '',
      spans: workedSpansBlock([chain]),
      msgCount: chain.msgCount,
    }
  }),
)

export function useProjectRangeSummaryBlock({
  projectId,
  projectLabel,
  rangeStartDate,
  rangeEndDate,
  chains,
}: UseProjectRangeSummaryArgs): UseProjectRangeSummaryResult {
  // With the days it is of: another week never shows the summary of the one before. The same days with more work in
  // them keep theirs until the new one is written.
  const rangeKey = `${projectId}|${rangeStartDate}|${rangeEndDate}`
  const [written, setWritten] = useState<{ of: string; summary: ProjectRangeSummary | null } | null>(null)
  const summary = written?.of === rangeKey ? written.summary : null
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inputKey = useMemo(
    () =>
      `${projectId}|${rangeStartDate}|${rangeEndDate}|${chains
        .map(c => `${c.key}:${Date.parse(c.endedIso) - Date.parse(c.startedIso)}`)
        .sort()
        .join(',')}`,
    [projectId, rangeStartDate, rangeEndDate, chains],
  )

  /** The range on screen: what was asked for another one is stored there, and not shown here. */
  const shownKey = useRef(inputKey)
  useEffect(() => { shownKey.current = inputKey }, [inputKey])

  const run = useCallback(
    async (refresh: boolean, providerOverride?: AiActivityRangeSummaryProvider) => {
      if (chains.length === 0) return
      setLoading(true)
      setError(null)
      try {
        const enriched = await digestedChains(chains, await digests())
        const result = await (await summaries()).ensureRangeSummaryOrch({
          projectId,
          projectLabel: projectLabel ?? projectId,
          rangeStartDate,
          rangeEndDate,
          chains: enriched,
          refresh,
          providerOverride,
        })
        if (shownKey.current === inputKey) setWritten({ of: rangeKey, summary: result })
      } catch (err) {
        if (shownKey.current === inputKey) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (shownKey.current === inputKey) setLoading(false)
      }
    },
    [chains, inputKey, projectId, projectLabel, rangeKey, rangeStartDate, rangeEndDate],
  )

  // Load-or-generate whenever the effective input changes, or the range has become quiet enough to
  // be written: asked on each drawing (the activity loading again draws it), so it needs no timer.
  const isQuiet = isRangeSettledBlock(chains)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError(null)
      try {
        if (chains.length === 0) {
          if (!cancelled) setWritten(null)
          return
        }
        const enriched = await digestedChains(chains, await digests())
        const result = await (await summaries()).ensureRangeSummaryOrch({
          projectId,
          projectLabel: projectLabel ?? projectId,
          rangeStartDate,
          rangeEndDate,
          chains: enriched,
        })
        if (!cancelled) setWritten({ of: rangeKey, summary: result })
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputKey, isQuiet])

  return { summary, loading, error, run }
}
