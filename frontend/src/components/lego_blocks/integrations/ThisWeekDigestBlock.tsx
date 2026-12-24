import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import HomeTileBlock, { HomeTileFigureBlock } from '@/components/lego_blocks/units/HomeTileBlock'
import { useMemo, useRef, useState, useEffect, useCallback } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
  projectDigestBlock,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import ProjectWorkRowBlock from '@/components/lego_blocks/integrations/ProjectWorkRowBlock'
import { cn } from '@/lib/utils'
import {
  AI_ACTIVITY_RANGE_SUMMARY_PROVIDER_EVENT,
  AI_ACTIVITY_SET_MODE_EVENT,
  AI_ACTIVITY_USABLE_HOURS_EVENT,
  getAiActivityUsableHours,
  getAiActivityRangeSummaryProvider,
  getAiActivitySetMode,
  type AiActivityRangeSummaryProvider,
} from '@/services/lego_blocks/units/storageKeyBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { isoLocalDateBlock, localDaysBetweenBlock, weekDigestWindowsBlock, type WeekDigestWindowBlock } from '@/services/lego_blocks/units/weekDigestWindowsBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** Small badge derived from the user's range-summary provider setting. All
 *  projects in a section use the same strategy, so we show one badge next
 *  to the section header instead of repeating it per project. The actual
 *  provider that ran may differ (fallback on failure) — the underlying
 *  summary records that, but here we prioritize signal-to-noise. */
function providerBadgeFor(provider: AiActivityRangeSummaryProvider): { label: string; className: string } | null {
  // Small coloured text, no pill background — quiet source marker, matches
  // the compact styling used everywhere else the provider is surfaced.
  switch (provider) {
    case 'claude-cli':
      return { label: 'claude', className: 'text-tone-orange' }
    case 'local':
      return { label: 'local', className: 'text-success' }
    case 'off':
    default:
      return { label: 'Rules based', className: 'text-muted-foreground' }
  }
}

interface ThisWeekDigestBlockProps {
  /** 'card' (default) is the block inside a card on Home. 'tile' is the phone
   *  Home tile: the totals only, as a button that calls `onOpen`. 'page' is
   *  the full-screen page that tile opens: no heading of its own (the page's
   *  title bar says it) and no inner frame or inner scroll — the page scrolls. */
  surface?: 'card' | 'tile' | 'page'
  onOpen?: () => void
}

/** A choice from Settings, followed as it changes there, in this window or another. */
function useStoredChoice<T>(event: string, read: () => T): T {
  const [value, setValue] = useState<T>(read)
  useEffect(() => {
    const onChange = () => setValue(read())
    window.addEventListener(event, onChange)
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener(event, onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [event, read])
  return value
}

// One window: its chains (excluding noise buckets), project digest, and
// a compact summary.
// Also captures the range-summary inputs (top project + iso date bounds)
// so the range-summary card can render at the top of each section without
// reshaping state per-render.
function digestSection(w: WeekDigestWindowBlock, all: ActivityChain[]) {
  const chains = all.filter(c => {
    if (c.project.startsWith('[') && c.project.endsWith(']')) return false
    const t = Date.parse(c.startedIso)
    return Number.isFinite(t) && t >= w.startMs && t <= w.endMs
  })
  const digest = projectDigestBlock(chains)
  const msgs = chains.reduce((n, c) => n + c.msgCount, 0)
  return {
    ...w,
    digest,
    summary: {
      durLabel: fmtDurationMsBlock(mergedDurationMsBlock(chains)),
      chains: chains.length,
      msgs,
    },
    /** Non-noise ActivityChain objects in this window — the per-project
     *  range-summary card needs them to hand into the orchestrator. */
    rawChains: chains,
    rangeStartDate: isoLocalDateBlock(w.startMs),
    rangeEndDate: isoLocalDateBlock(w.endMs),
    totalMs: mergedDurationMsBlock(chains),
    days: localDaysBetweenBlock(w.startMs, w.endMs),
  }
}

type Section = ReturnType<typeof digestSection>

// Scroll affordance: the digest list often overflows the card, but the
// overflow isn't visible without a hint. Track edge positions to show
// top/bottom chevrons only when there's more content in that direction.
function useDigestScroll(sections: Section[]) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [canUp, setCanUp] = useState(false)
  const [canDown, setCanDown] = useState(false)

  const syncScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanUp(el.scrollTop > 4)
    setCanDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4)
  }, [])

  useEffect(() => {
    syncScroll()
    const el = scrollRef.current
    if (!el) return
    const obs = new ResizeObserver(syncScroll)
    obs.observe(el)
    return () => obs.disconnect()
  }, [syncScroll, sections])

  const scrollByPage = useCallback((dir: 1 | -1) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ top: dir * el.clientHeight * 0.8, behavior: 'smooth' })
  }, [])
  return { scrollRef, syncScroll, canUp, canDown, scrollByPage }
}

/** The phone Home tile: the totals only. */
function WorkedOnTile({ sections, totals, durLabel, loading, setMode, isDark, onOpen }: {
  sections: Section[]
  totals: { chains: number; msgs: number }
  durLabel: string
  loading: boolean
  setMode: boolean
  isDark: boolean
  onOpen: (() => void) | undefined
}) {
  // Time per project across the tile's windows, biggest first — drawn as one
  // thin stacked bar, so the tile shows what the hours were made of.
  const perProject = new Map<string, number>()
  for (const section of sections) {
    for (const d of section.digest) {
      perProject.set(d.project, (perProject.get(d.project) ?? 0) + d.durationMs)
    }
  }
  const shares = Array.from(perProject.entries()).sort((a, b) => b[1] - a[1])
  const sharesTotal = shares.reduce((n, [, ms]) => n + ms, 0)
  return (
    <HomeTileBlock label="Worked on" onOpen={onOpen ?? (() => {})}>
      <HomeTileFigureBlock
        figure={loading ? '…' : totals.chains > 0 ? durLabel : '0h'}
        line={
          loading
            ? 'Reading the sessions…'
            : totals.chains > 0
              ? `${formatTabCountBlock(totals.chains, 'chain')} · ${formatTabCountBlock(totals.msgs, 'message')}`
              : setMode
                ? 'Nothing these two sets'
                : 'Nothing yet this week'
        }
      />
      {sharesTotal > 0 && (
        <span aria-hidden className="mt-4 flex h-[5px] gap-[2px] overflow-hidden rounded-full">
          {shares.slice(0, 6).map(([project, ms]) => (
            <span
              key={project}
              style={{
                flexGrow: ms,
                flexBasis: 0,
                minWidth: 3,
                background: getProjectColor(project, isDark).stroke,
                opacity: 0.75,
              }}
            />
          ))}
        </span>
      )}
    </HomeTileBlock>
  )
}

/** Share of the usable time the set has had so far. */
function ShareOfUsable({ section, usableHours }: { section: Section; usableHours: number }) {
  // Only days that have started (a week in progress counts Mon→today,
  // not the days still ahead), each worth the user's
  // usable hours. Today counts as a whole day, so it fills
  // up honestly as the day goes.
  const today = isoLocalDateBlock(Date.now())
  const daysSoFar = section.days.filter(d => d <= today).length
  const usableMs = daysSoFar * usableHours * 3_600_000
  if (usableMs <= 0) return <span className="w-[calc(2.5rem*var(--grow-small,1))]" aria-hidden />
  const pct = Math.round((section.totalMs / usableMs) * 100)
  return (
    <span
      className="w-[calc(2.5rem*var(--grow-small,1))] text-right text-caption tabular-nums text-muted-foreground"
      title={`${section.summary.durLabel} of ${fmtDurationMsBlock(usableMs)} usable (${daysSoFar} day${daysSoFar === 1 ? '' : 's'} × ${usableHours}h · Settings ▸ AI Activity)`}
    >
      {pct}%
    </span>
  )
}

function DigestSection({ section, isFirst, usableHours, isDark }: { section: Section; isFirst: boolean; usableHours: number; isDark: boolean }) {
  return (
    <div className="space-y-2">
      {/* Section header renders in every mode now — the card's own
          title no longer names the window, so this row is where
          "THIS WEEK · date range" (or THIS SET / PREV SET) shows. */}
      <div
        className={
          !isFirst
            ? 'flex items-baseline justify-between gap-3 border-t border-border/30 pt-3'
            : 'flex items-baseline justify-between gap-3'
        }
      >
        <div className="flex items-baseline gap-2 large-text:flex-wrap large-text:gap-y-0">
          <span className="text-label leading-4 font-semibold text-foreground/80">
            {section.heading}
          </span>
          <span className="whitespace-nowrap text-micro text-muted-foreground">{section.label}</span>
        </div>
        {section.summary.chains > 0 && (
          // Same columns as the project rows (time · % · chevron), so
          // the set total sits right above the project times.
          <span className="flex items-baseline gap-3">
            <span
              className="w-[calc(3.5rem*var(--grow-small,1))] text-right text-label tabular-nums text-foreground/80"
              title={`${formatTabCountBlock(section.summary.chains, 'chain')} · ${formatTabCountBlock(section.summary.msgs, 'message')}`}
            >
              {section.summary.durLabel}
            </span>
            <ShareOfUsable section={section} usableHours={usableHours} />
            <span className="w-3.5" aria-hidden />
          </span>
        )}
      </div>
      {section.digest.length === 0 ? (
        <p className="text-label text-muted-foreground">Nothing in these days.</p>
      ) : (
        <div className="space-y-1">
          {section.digest.map(d => (
            <ProjectWorkRowBlock
              key={d.project}
              projectId={d.project}
              label={projectLabelBlock(d.project)}
              color={getProjectColor(d.project, isDark).stroke}
              durationMs={d.durationMs}
              sectionMs={section.totalMs}
              days={section.days}
              chains={section.rawChains.filter(c => c.project === d.project)}
              rangeStartDate={section.rangeStartDate}
              rangeEndDate={section.rangeEndDate}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function ThisWeekDigestBlock({ surface = 'card', onOpen }: ThisWeekDigestBlockProps = {}) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  // 30d covers both the current week and the last two 3-day sets (max reach
  // back is ~6 days). The card filters down to its own window itself, so the
  // preset only needs to be wide enough.
  const activity = useAiActivityBlock('30d')

  const setMode = useStoredChoice(AI_ACTIVITY_SET_MODE_EVENT, getAiActivitySetMode)

  const usableHours = useStoredChoice(AI_ACTIVITY_USABLE_HOURS_EVENT, getAiActivityUsableHours)

  // Range-summary provider — all projects in this card share the same
  // strategy, so we surface one badge per section rather than repeating it
  // on every project row.
  const provider = useStoredChoice(AI_ACTIVITY_RANGE_SUMMARY_PROVIDER_EVENT, getAiActivityRangeSummaryProvider)
  const providerBadge = useMemo(() => providerBadgeFor(provider), [provider])

  const windows = useMemo(() => weekDigestWindowsBlock(activity.todayIso, setMode), [setMode, activity.todayIso])

  const sections = useMemo(() => windows.map(w => digestSection(w, activity.chains)), [windows, activity.chains])

  // Header numbers roll up across all windows so the top-line stays a
  // single glance at the current rhythm unit(s).
  const totalSummary = useMemo(() => {
    return sections.reduce(
      (acc, s) => ({
        chains: acc.chains + s.summary.chains,
        msgs: acc.msgs + s.summary.msgs,
      }),
      { chains: 0, msgs: 0 },
    )
  }, [sections])
  const totalDurLabel = useMemo(() => {
    const allChains = activity.chains.filter(c => {
      if (c.project.startsWith('[') && c.project.endsWith(']')) return false
      const t = Date.parse(c.startedIso)
      if (!Number.isFinite(t)) return false
      return sections.some(s => t >= s.startMs && t <= s.endMs)
    })
    return fmtDurationMsBlock(mergedDurationMsBlock(allChains))
  }, [activity.chains, sections])

  const { scrollRef, syncScroll, canUp, canDown, scrollByPage } = useDigestScroll(sections)

  if (surface === 'tile') {
    return (
      <div ref={hostRef} className="h-full">
        <WorkedOnTile sections={sections} totals={totalSummary} durLabel={totalDurLabel} loading={activity.loading} setMode={setMode} isDark={isDark} onOpen={onOpen} />
      </div>
    )
  }
  const onPage = surface === 'page'

  return (
    <div ref={hostRef} className={onPage ? undefined : 'flex h-full min-h-0 flex-col'}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          {/* The individual section headers below already carry the window
              label (THIS SET / PREV SET / date range), so the card's own
              heading just says the intent once, cleanly. */}
          {!onPage && (
          <HeadingBlock level="section" className="mb-0">What you worked on</HeadingBlock>
          )}
          {providerBadge && (
            <span
              className={cn('block text-caption', providerBadge.className)}
              title={`Range summaries in this card use "${provider}" (Settings → AI Activity → Range summary provider)`}
            >
              {providerBadge.label}
            </span>
          )}
        </div>
        {/* Just the combined time; chains and msgs were dropped as noise next
            to the per-set totals below. */}
        {totalSummary.chains > 0 && (
          // In the time column the set lines and project rows use, so all the
          // hours on the card sit right-aligned on one line.
          <span className="flex items-baseline gap-3">
            <strong className="min-w-[calc(3.5rem*var(--grow-small,1))] whitespace-nowrap text-right text-label leading-4 tabular-nums text-foreground/85">{totalDurLabel}</strong>
            <span className="w-[calc(2.5rem*var(--grow-small,1))]" aria-hidden />
            <span className="w-3.5" aria-hidden />
          </span>
        )}
      </div>

      <div className={cn('relative mt-3', !onPage && 'flex-1 min-h-0')}>
      <div
        ref={scrollRef}
        onScroll={syncScroll}
        className={
          onPage
            ? undefined
            : 'h-full overflow-y-auto'
        }
      >
        {activity.loading ? (
          <LoadingStateBlock bare rows={3} label="Reading the sessions" />
        ) : activity.error && totalSummary.chains === 0 ? (
          <StateLineBlock inline kind="failed" action={{ label: 'Try again', onClick: activity.refresh }}>{activity.error}</StateLineBlock>
        ) : totalSummary.chains === 0 ? (
          <StateLineBlock inline kind="empty">{setMode ? 'No AI activity in this set or the previous one.' : 'No AI activity yet this week.'}</StateLineBlock>
        ) : (
          <div className="space-y-5">
            {sections.map((section, sIdx) => (
              <DigestSection key={section.key} section={section} isFirst={sIdx === 0} usableHours={usableHours} isDark={isDark} />
            ))}
          </div>
        )}
      </div>

      {canUp && (
        <Button type="button" variant="outline" size="sm" square onClick={() => scrollByPage(-1)} aria-label="Scroll up" className="absolute right-2 top-2 z-10"><ChevronUp /></Button>
      )}
      {canDown && (
        <Button type="button" variant="outline" size="sm" square onClick={() => scrollByPage(1)} aria-label="Scroll down" className="absolute bottom-2 right-2 z-10"><ChevronDown /></Button>
      )}
      </div>
    </div>
  )
}
