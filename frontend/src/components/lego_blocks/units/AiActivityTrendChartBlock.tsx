import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { memo, useMemo, useEffect, useState } from 'react'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { scienceBarAddsUpBlock } from '@/services/lego_blocks/units/scienceBarsReadBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import type { ScienceBarRowBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import type {
  ActivityDay,
  ActivityProject,
} from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import ChartAsTableBlock from '@/components/lego_blocks/units/ChartAsTableBlock'
import { CHART_ROOM_CLASS_BLOCK, getProjectColor, projectSurfaceBlock } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import {
  AI_ACTIVITY_REST_DAYS_EVENT,
  getAiActivityRestDays,
} from '@/services/lego_blocks/units/storageKeyBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

interface AiActivityTrendChartBlockProps {
  days: ActivityDay[]
  /** Chains in range — the duration source (days only carry msg counts). */
  chains: ActivityChain[]
  projects: ActivityProject[]
  /** Today's local day; picks the month whose rest days are marked. */
  todayIso: string
  /** When set, only that project's series is plotted (solo view). */
  filterProject?: string | null
  /** Hide noise buckets ([auto-commit], [telegram]). */
  hideNoise?: boolean
  /** Currently selected day — for visual selection state if we want it later. */
  selectedDate?: string | null
  /** Click on a data point selects/unselects that day. Mirrors the heatmap. */
  onSelectDate?: (date: string | null) => void
  /** Render the per-day total duration as a small pill above each peak. */
  showSessionCounts?: boolean
}

const HOUR_MS = 3_600_000
const HOURS = { name: 'Hours', format: (value: number) => `${value}h`, isWhole: true }
const sayHours = (hours: number) => fmtDurationMsBlock(hours * HOUR_MS)

function formatTickDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
}

function formatTooltipDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric' })
}

/** The hours of each day in words, the longest first. */
const TrendInWordsBlock = memo(function TrendInWordsBlock({ days, projects, msByDay }: {
  days: ReadonlyArray<{ date: string }>
  projects: ReadonlyArray<{ name: string }>
  msByDay: ReadonlyMap<string, ReadonlyMap<string, number>>
}) {
  const rows = days.map(({ date }) => {
    const parts = projects.map(({ name }) => ({ name, ms: msByDay.get(date)?.get(name) ?? 0 })).filter(({ ms }) => ms > 0).sort((a, b) => b.ms - a.ms)
    return { key: date, cells: [formatTooltipDate(date), parts.map(({ name, ms }) => `${projectLabelBlock(name)} ${fmtDurationMsBlock(ms)}`).join('; ') || 'Nothing'] }
  })
  return <ChartAsTableBlock caption="Time spent each day" head={['Day', 'On']} rows={rows} />
})

export default function AiActivityTrendChartBlock({
  days,
  chains,
  projects,
  todayIso,
  filterProject = null,
  hideNoise = true,
  selectedDate = null,
  onSelectDate,
}: AiActivityTrendChartBlockProps) {
  const [restDays, setRestDays] = useState<number[]>(() => getAiActivityRestDays())
  useEffect(() => {
    const onRestDays = () => setRestDays(getAiActivityRestDays())
    window.addEventListener(AI_ACTIVITY_REST_DAYS_EVENT, onRestDays)
    window.addEventListener('storage', onRestDays)
    return () => {
      window.removeEventListener(AI_ACTIVITY_REST_DAYS_EVENT, onRestDays)
      window.removeEventListener('storage', onRestDays)
    }
  }, [])

  // Rest-day ISO dates within the current calendar month. Historical months
  // are intentionally excluded — rest cadence is forward-looking, so past
  // days don't get recolored just because today's weekday preferences say so.
  const restDayIsos = useMemo(() => {
    if (restDays.length === 0) return [] as string[]
    const set = new Set(restDays)
    const now = new Date(todayIso + 'T00:00:00')
    const year = now.getFullYear()
    const month = now.getMonth()
    const monthLen = new Date(year, month + 1, 0).getDate()
    const out: string[] = []
    for (let d = 1; d <= monthLen; d++) {
      const date = new Date(year, month, d)
      if (set.has(date.getDay())) out.push(isoDayLocalBlock(date))
    }
    return out
  }, [restDays, todayIso])

  // First-of-month ISO dates present in the window — passive calendar
  // orientation on a multi-month view. Rendered as a faint solid gridline,
  // deliberately distinct from the amber dashed rest-day lines (structure vs
  // signal). `date` is `YYYY-MM-DD`, so the 1st is just the `-01` suffix.
  const monthStartIsos = useMemo(
    () => days.map(d => d.date).filter(date => date.endsWith('-01')),
    [days],
  )

  const visibleProjects = useMemo(() => {
    let list = projects
    if (hideNoise) list = list.filter(p => !p.isNoise)
    if (filterProject) list = list.filter(p => p.name === filterProject)
    return list
  }, [projects, hideNoise, filterProject])

  // Per-day, per-project merged duration (ms). Days only carry msg counts, so
  // duration is computed here from the chains' [start, end] windows — bucketed
  // by the day the chain started in, consistent with the heatmap/drill views.
  const durMsByDateProject = useMemo(() => {
    const byDate = new Map<string, Map<string, ActivityChain[]>>()
    for (const c of chains) {
      const localDay = wakingDayBlock(c.startedIso)
      let byProject = byDate.get(localDay)
      if (!byProject) {
        byProject = new Map()
        byDate.set(localDay, byProject)
      }
      const arr = byProject.get(c.project)
      if (arr) arr.push(c)
      else byProject.set(c.project, [c])
    }
    const out = new Map<string, Map<string, number>>()
    for (const [date, byProject] of byDate) {
      const durs = new Map<string, number>()
      for (const [project, list] of byProject) durs.set(project, mergedDurationMsBlock(list))
      out.set(date, durs)
    }
    return out
  }, [chains])

  // Hours, so that the axis reads naturally. Two projects at the same moment are one hour of the day, as in every other total.
  const rows = useMemo(() => {
    const names = new Set(visibleProjects.map(p => p.name))
    const byDay = new Map<string, ActivityChain[]>()
    for (const chain of chains) {
      if (!names.has(chain.project)) continue
      const day = wakingDayBlock(chain.startedIso)
      const own = byDay.get(day)
      if (own) own.push(chain); else byDay.set(day, [chain])
    }
    return days.map(({ date }): ScienceBarRowBlock => ({
      key: date,
      name: formatTickDate(date),
      values: visibleProjects.map(p => (durMsByDateProject.get(date)?.get(p.name) ?? 0) / HOUR_MS),
      total: mergedDurationMsBlock(byDay.get(date) ?? []) / HOUR_MS,
    }))
  }, [days, chains, visibleProjects, durMsByDateProject])
  const series = useMemo(() => visibleProjects.map(p => ({ key: p.name, name: projectLabelBlock(p.name), color: projectSurfaceBlock(p.name) })), [visibleProjects])
  const guides = useMemo(() => {
    const colour = (part: 'period' | 'restDay') => ({ light: chartPartsBlock(false)[part], dark: chartPartsBlock(true)[part] })
    return [
      ...monthStartIsos.map(row => ({ row, color: colour('period') })),
      ...restDayIsos.map(row => ({ row, color: colour('restDay'), isDashed: true })),
    ]
  }, [monthStartIsos, restDayIsos])
  const { hostRef, isDark } = useDarkModeClassBlock()

  return (
    <div ref={hostRef} className="relative min-w-0">
      <TrendInWordsBlock days={days} projects={visibleProjects} msByDay={durMsByDateProject} />
      <ScienceChartBlock
        bare
        kind="bars"
        layout="stack"
        isTime
        isQuiet
        legend={false}
        tall={150}
        className={CHART_ROOM_CLASS_BLOCK}
        title="AI activity by day"
        measure={HOURS}
        say={sayHours}
        series={series}
        rows={rows}
        guides={guides}
        picked={selectedDate}
        tip={row => ({
          title: formatTooltipDate(row.key),
          side: `${sayHours(row.total ?? 0)}${scienceBarAddsUpBlock(row) ? '' : ' together'}`,
          rows: visibleProjects.flatMap((p, at) => (row.values[at] ? [{ key: p.name, name: projectLabelBlock(p.name), value: sayHours(row.values[at]!), color: getProjectColor(p.name, isDark).stroke }] : [])).reverse(),
        })}
        // The picked day again lets it go, as on the calendar.
        onPick={onSelectDate && (row => onSelectDate(selectedDate === row.key ? null : row.key))}
      />
    </div>
  )
}
