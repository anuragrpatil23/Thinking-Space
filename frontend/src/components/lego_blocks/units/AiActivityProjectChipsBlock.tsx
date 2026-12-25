import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import type { ActivityProject } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { fmtDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'

const HOUR_MS = 3_600_000
/** Coarse duration for the project list — this is a 90-day overview, so exact
 *  minutes ("85h 55m") just add noise. Round to whole hours with a ~; keep the
 *  precise value for sub-hour projects (rounding those to ~0h loses them). */
function fmtCoarseDurationBlock(ms: number): string {
  if (ms < HOUR_MS) return fmtDurationMsBlock(ms)
  return `~${Math.round(ms / HOUR_MS)}h`
}

interface AiActivityProjectChipsBlockProps {
  projects: ActivityProject[]
  activeProject: string | null
  onSelect: (project: string | null) => void
  /** When true, noise buckets ([auto-commit], [telegram]) are hidden. */
  hideNoise?: boolean
  /** `grid`: every name. `short`: the largest few, the rest behind a button. `line`: one line that slides sideways, the picked one first. */
  shape?: 'grid' | 'short' | 'line'
}

const SHORT_COUNT_BLOCK = 6

export default function AiActivityProjectChipsBlock({
  projects,
  activeProject,
  onSelect,
  hideNoise = true,
  shape = 'grid',
}: AiActivityProjectChipsBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const [showAll, setShowAll] = useState(false)
  const all = useMemo(
    () => (hideNoise ? projects.filter(p => !p.isNoise) : projects),
    [projects, hideNoise],
  )
  const picked = all.find(p => p.name === activeProject)
  const line = shape === 'line'
  const folds = shape === 'short' && all.length > SHORT_COUNT_BLOCK + 1
  // A picked name is never among the hidden ones.
  const visible = line && picked ? [picked, ...all.filter(p => p !== picked)]
    : folds && !showAll ? all.filter((p, index) => index < SHORT_COUNT_BLOCK || p === picked)
      : all

  if (visible.length === 0) {
    return (
      <div className="text-label leading-4 text-muted-foreground">
        No projects in these days.
      </div>
    )
  }

  return (
    // By the room it has, not the window's: beside the graph four columns cut each name to three letters.
    <div ref={hostRef} className="[container-type:inline-size]">
    {/* Drawn anew for another pick, so the line stands at its start, where the picked one is. */}
    <div key={line ? activeProject : undefined} className={line ? 'ltm-hscroll-bare flex gap-1.5 overflow-x-auto px-4' : 'grid grid-cols-2 gap-x-3 gap-y-0.5 [@container(min-width:560px)]:grid-cols-3 [@container(min-width:760px)]:grid-cols-4'}>
      {visible.map(p => {
        const color = getProjectColor(p.name, isDark)
        const active = activeProject === p.name
        return (
          <button
            key={p.name}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(active ? null : p.name)}
            className={cn(
              'flex items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 text-left text-caption transition-colors [@media(pointer:coarse)]:min-h-11',
              'hover:border-border/40 hover:bg-card/40',
              active && 'border-border/60 bg-card/60',
              line && 'min-h-9 shrink-0 rounded-full border-border/60 bg-card px-3',
            )}
            style={{ background: active ? color.chipBg : undefined }}
            title={`${projectLabelBlock(p.name)} · ${fmtDurationMsBlock(p.totalMs)} · ${formatTabCountBlock(p.totalSessions, 'session')} · ${formatTabCountBlock(p.totalMsgs, 'message')}`}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: color.stroke }}
              aria-hidden
            />
            <ProjectColorNameBlock project={p.name} className="flex-1 truncate font-medium">{projectLabelBlock(p.name)}</ProjectColorNameBlock>
            <span className={cn('shrink-0 tabular-nums', active ? 'text-foreground/80' : 'text-muted-foreground')}>
              {fmtCoarseDurationBlock(p.totalMs)}
            </span>
          </button>
        )
      })}
    </div>
    {folds && (
      <button type="button" onClick={() => setShowAll(open => !open)} aria-expanded={showAll} className="ltm-touch-reach min-h-11 px-1.5 text-label text-muted-foreground">
        {showAll ? 'Fewer projects' : `${all.length - visible.length} more projects`}
      </button>
    )}
    </div>
  )
}
