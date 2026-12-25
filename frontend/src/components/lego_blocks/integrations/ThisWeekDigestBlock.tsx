import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import HomeTileBlock, { HomeTileFigureBlock } from '@/components/lego_blocks/units/HomeTileBlock'
import { useMemo, useRef, useState, useEffect, useCallback } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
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
import { weekDigestSectionBlock, type WeekDigestSectionBlock } from '@/services/lego_blocks/units/weekDigestSectionBlock'
import { weekDigestWindowsBlock } from '@/services/lego_blocks/units/weekDigestWindowsBlock'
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
      return { label: 'Not written by AI', className: 'text-muted-foreground' }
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

// Scroll affordance: the digest list often overflows the card, but the
// overflow isn't visible without a hint. Track edge positions to show
// top/bottom chevrons only when there's more content in that direction.
function useDigestScroll(sections: WeekDigestSectionBlock[]) {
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
  sections: WeekDigestSectionBlock[]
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
    for (const d of section.projects) {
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
              ? formatTabCountBlock(totals.chains, 'piece of work', 'pieces of work')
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
function ShareOfUsable({ section, usableHours }: { section: WeekDigestSectionBlock; usableHours: number }) {
  // Every day of the window has started: it ends today. Each is worth the user's usable hours,
  // today too, so it fills up honestly as the day goes.
  const daysSoFar = section.days.length
  const usableMs = daysSoFar * usableHours * 3_600_000
  if (usableMs <= 0) return <span className="w-[calc(2.5rem*var(--grow-small,1))]" aria-hidden />
  const pct = Math.round((section.totalMs / usableMs) * 100)
  return (
    <span
      className="w-[calc(2.5rem*var(--grow-small,1))] text-right text-caption tabular-nums text-muted-foreground"
      title={`${fmtDurationMsBlock(section.totalMs)} of ${fmtDurationMsBlock(usableMs)} usable (${daysSoFar} day${daysSoFar === 1 ? '' : 's'} × ${usableHours}h · Settings ▸ AI Activity)`}
    >
      {pct}%
    </span>
  )
}

function DigestSection({ section, isFirst, usableHours, isDark }: { section: WeekDigestSectionBlock; isFirst: boolean; usableHours: number; isDark: boolean }) {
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
        {section.chains.length > 0 && (
          // Same columns as the project rows (time · % · chevron), so
          // the set total sits right above the project times.
          <span className="flex items-baseline gap-3">
            <span
              className="w-[calc(3.5rem*var(--grow-small,1))] text-right text-label tabular-nums text-foreground/80"
              title={`${formatTabCountBlock(section.chains.length, 'piece of work', 'pieces of work')} · ${formatTabCountBlock(section.msgs, 'message')}`}
            >
              {fmtDurationMsBlock(section.totalMs)}
            </span>
            <ShareOfUsable section={section} usableHours={usableHours} />
            <span className="w-3.5" aria-hidden />
          </span>
        )}
      </div>
      {section.projects.length === 0 ? (
        <p className="text-label text-muted-foreground">Nothing in these days.</p>
      ) : (
        <div className="space-y-1">
          {section.projects.map(d => (
            <ProjectWorkRowBlock
              key={d.project}
              projectId={d.project}
              label={projectLabelBlock(d.project)}
              color={getProjectColor(d.project, isDark).stroke}
              durationMs={d.durationMs}
              sectionMs={section.totalMs}
              days={section.days}
              chains={section.chains.filter(c => c.project === d.project)}
              rangeStartDate={section.startIso}
              rangeEndDate={section.endIso}
            />
          ))}
          {section.isSideBySide && (
            <p className="pt-1 text-caption text-muted-foreground">Some of this ran at the same time. Each line has its own time in full, so lines can add up to more than what they are part of; a project and the total count such time once.</p>
          )}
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
  const activity = useAiActivityBlock('30d', 'me')

  const setMode = useStoredChoice(AI_ACTIVITY_SET_MODE_EVENT, getAiActivitySetMode)

  const usableHours = useStoredChoice(AI_ACTIVITY_USABLE_HOURS_EVENT, getAiActivityUsableHours)

  // Range-summary provider — all projects in this card share the same
  // strategy, so we surface one badge per section rather than repeating it
  // on every project row.
  const provider = useStoredChoice(AI_ACTIVITY_RANGE_SUMMARY_PROVIDER_EVENT, getAiActivityRangeSummaryProvider)
  const providerBadge = useMemo(() => providerBadgeFor(provider), [provider])

  const windows = useMemo(() => weekDigestWindowsBlock(activity.todayIso, setMode), [setMode, activity.todayIso])

  const sections = useMemo(() => windows.map(w => weekDigestSectionBlock(w, activity.chains)), [windows, activity.chains])

  // Header numbers roll up across all windows so the top-line stays a
  // single glance at the current rhythm unit(s).
  const totalSummary = useMemo(() => {
    return sections.reduce(
      (acc, s) => ({
        chains: acc.chains + s.chains.length,
        msgs: acc.msgs + s.msgs,
      }),
      { chains: 0, msgs: 0 },
    )
  }, [sections])
  const totalDurLabel = useMemo(() => fmtDurationMsBlock(mergedDurationMsBlock(sections.flatMap(s => s.chains))), [sections])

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
          {providerBadge && totalSummary.chains > 0 && (
            <span
              className={cn('block text-caption', providerBadge.className)}
              title="Who writes the summaries here is set in Settings, under AI"
            >
              {providerBadge.label}
            </span>
          )}
        </div>
        {/* Of two sets; of one week its own line says it. Just the combined time; chains and msgs were dropped as noise next
            to the per-set totals below. */}
        {sections.length > 1 && totalSummary.chains > 0 && (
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
