import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { useMemo } from 'react'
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
  /** The sessions are still being read, so none yet is not "none". */
  loading?: boolean
  /** When true, noise buckets ([auto-commit], [telegram]) are hidden. */
  hideNoise?: boolean
}

export default function AiActivityProjectChipsBlock({
  projects,
  activeProject,
  onSelect,
  loading = false,
  hideNoise = true,
}: AiActivityProjectChipsBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const visible = useMemo(
    () => (hideNoise ? projects.filter(p => !p.isNoise) : projects),
    [projects, hideNoise],
  )

  if (visible.length === 0) {
    return (
      <div className="text-xs text-muted-foreground">
        {loading ? 'Loading sessions…' : 'No projects in these days.'}
      </div>
    )
  }

  return (
    // By the room it has, not the window's: beside the graph four columns cut each name to three letters.
    <div ref={hostRef} className="[container-type:inline-size]">
    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 [@container(min-width:560px)]:grid-cols-3 [@container(min-width:760px)]:grid-cols-4">
      {visible.map(p => {
        const color = getProjectColor(p.name, isDark)
        const active = activeProject === p.name
        return (
          <button
            key={p.name}
            type="button"
            onClick={() => onSelect(active ? null : p.name)}
            className={cn(
              'flex items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 text-left text-caption transition-colors [@media(pointer:coarse)]:min-h-11',
              'hover:border-border/40 hover:bg-card/40',
              active && 'border-border/60 bg-card/60',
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
            <span className="shrink-0 tabular-nums text-foreground/60">
              {fmtCoarseDurationBlock(p.totalMs)}
            </span>
          </button>
        )
      })}
    </div>
    </div>
  )
}
