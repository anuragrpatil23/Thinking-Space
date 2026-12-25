import { mergedSpansMsBlock, type WorkedSpanBlock } from '@/services/lego_blocks/units/workedSpansBlock'
import { useMemo, memo } from 'react'
import HomeTileBlock from '@/components/lego_blocks/units/HomeTileBlock'
import { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { fmtDayMonthBlock } from '@/services/lego_blocks/units/aiActivityStripBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

/**
 * Home's stand-in for the AI activity card on a phone: today's date and one
 * line about the day, the whole thing a button that opens the full page.
 *
 * Home on a phone is a column of things to glance at; the full card there was
 * several screens of tables inside it. The tile says what the card's first
 * screen said — which day, how much, mostly what — and leaves the rest a tap
 * away.
 */
// memo: Home redraws on every address change (useNavigate), and each redraw of this tile animated
// every bar of its chart again. With a stable onOpen it is skipped.
export default memo(function AiActivityHomeTileBlock({ onOpen, isHalf = false }: {
  onOpen: () => void
  /** Half the screen wide: the week is a small mark beside the caption, and the line says how long only. */
  isHalf?: boolean
}) {
  const activity = useAiActivityBlock('7d', 'me')
  const { day, month, year } = fmtDayMonthBlock(activity.endIso)
  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)

  // The last seven days as bars: height is the day's tracked time, color is
  // the project that took most of it. The same two facts the full page's day
  // row carries, at a size that fits beside the date.
  const week = useMemo(() => {
    const byDate = new Map(activity.days.map(d => [d.date, d]))
    const end = new Date(activity.endIso + 'T00:00:00')
    const out: Array<{ date: string; ms: number; top: string | null }> = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(end)
      d.setDate(d.getDate() - i)
      const iso = isoDayLocalBlock(d)
      const spans: WorkedSpanBlock[] = []
      let top: string | null = null
      let topMs = 0
      for (const [project, v] of Object.entries(byDate.get(iso)?.byChainProjectDurationMs ?? {})) {
        if (project.startsWith('[') && project.endsWith(']')) continue
        spans.push(...byDate.get(iso)!.spansByProject[project] ?? [])
        if (v > topMs) {
          topMs = v
          top = project
        }
      }
      // Two projects at the same moment are one hour of the day
      out.push({ date: iso, ms: mergedSpansMsBlock(spans), top })
    }
    const max = out.reduce((m, d) => Math.max(m, d.ms), 0)
    return out.map(d => ({ ...d, share: max > 0 ? d.ms / max : 0 }))
  }, [activity.days, activity.endIso])

  const line = useMemo(() => {
    const chains = activity.todayChains
    if (activity.loading) return 'Reading the sessions…'
    if (chains.length === 0) return 'No sessions yet today'
    const byProject = new Map<string, typeof chains>()
    for (const c of chains) {
      const list = byProject.get(c.project)
      if (list) list.push(c)
      else byProject.set(c.project, [c])
    }
    let top: string | null = null
    let topMs = 0
    for (const [project, list] of byProject) {
      // Bracketed names are noise buckets, never "what today was about".
      if (project.startsWith('[') && project.endsWith(']')) continue
      const ms = mergedDurationMsBlock(list)
      if (ms > topMs) {
        topMs = ms
        top = project
      }
    }
    const total = fmtDurationMsBlock(mergedDurationMsBlock(chains))
    if (isHalf) return `${total} today`
    return top && byProject.size > 1
      ? `${total} today · mostly ${projectLabelBlock(top)}`
      : top
        ? `${total} today · ${projectLabelBlock(top)}`
        : `${total} today`
  }, [activity.todayChains, activity.loading, isHalf])

  const bars = (
    <span aria-hidden className={isHalf ? 'flex h-4 shrink-0 items-end gap-[3px]' : 'flex h-[52px] shrink-0 items-end gap-[5px]'}>
      {week.map((d, i) => (
        <span
          key={d.date}
          className={isHalf ? 'w-1 rounded-full' : 'w-[7px] rounded-full'}
          style={{
            // A stub for an empty day, so the week still reads as seven.
            height: d.ms > 0 ? `${Math.max(isHalf ? 25 : 12, d.share * 100)}%` : isHalf ? 3 : 4,
            background: d.top ? getProjectColor(d.top, isDark).stroke : chart.nothing,
            // Today at full strength, the days before it stepped back.
            opacity: i === week.length - 1 ? 1 : 0.5,
          }}
        />
      ))}
    </span>
  )

  return (
    <div ref={hostRef} className="h-full">
      <HomeTileBlock label="AI activity" onOpen={onOpen} accessory={isHalf ? bars : undefined}>
        <span className="mt-4 flex items-end justify-between gap-4">
          <span className="min-w-0">
            <span className="flex items-baseline gap-2 text-display leading-none tracking-[-0.03em]">
              <span className="font-normal text-foreground/60">{month}</span>
              <span className="font-semibold tabular-nums text-foreground">{day}</span>
              {year && <span className="font-normal text-foreground/60">{year}</span>}
            </span>
            <span className="mt-2.5 block truncate text-body text-muted-foreground">{line}</span>
          </span>
          {!isHalf && bars}
        </span>
      </HomeTileBlock>
    </div>
  )
})
