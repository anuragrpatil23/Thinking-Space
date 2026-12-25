import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { sittingWordsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'

interface AiActivityDrillProjectTotalsBlockProps {
  /** The chains in the current drill (day or range). */
  chains: ActivityChain[]
  /** Currently filtered project, if any — its chip is emphasized. */
  activeProject?: string | null
  /** Click a project to filter to it (toggles off when clicked again). */
  onSelectProject?: (project: string | null) => void
}

/**
 * Per-project wall-clock totals for the drilled set — the compact replacement
 * for the AI-generated range summary. Each project the drill touched shows its
 * merged active time (overlaps collapsed) so you see where the time went at a
 * glance; the table below gives the session-by-session breakdown.
 */
export default function AiActivityDrillProjectTotalsBlock({
  chains,
  activeProject = null,
  onSelectProject,
}: AiActivityDrillProjectTotalsBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()

  const totals = useMemo(() => {
    const byProject = new Map<string, ActivityChain[]>()
    for (const c of chains) {
      const list = byProject.get(c.project)
      if (list) list.push(c)
      else byProject.set(c.project, [c])
    }
    return Array.from(byProject.entries())
      .map(([project, projectChains]) => ({
        project,
        ms: mergedDurationMsBlock(projectChains),
        sittings: sittingWordsBlock(projectChains.flatMap(c => c.sessions)),
      }))
      .sort((a, b) => b.ms - a.ms)
  }, [chains])

  // Cross-project total = merged active time across every chain (overlaps
  // collapsed), matching the day header's total — not the sum of per-project
  // rows, which would double-count parallel work on two projects at once.
  const totalMs = useMemo(() => mergedDurationMsBlock(chains), [chains])

  if (totals.length === 0) return null

  return (
    // gap-x-2.5, not 4: at the wider gap a typical seven-project day ran a few
    // pixels over one line and left the last project orphaned on a second.
    <div ref={hostRef} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 [@media(pointer:coarse)]:gap-y-0">
      {totals.map(({ project, ms, sittings }) => {
        const color = getProjectColor(project, isDark)
        const label = projectLabelBlock(project)
        const active = activeProject === project
        const dimmed = activeProject != null && !active
        return (
          <button
            key={project}
            type="button"
            aria-pressed={onSelectProject ? active : undefined}
            onClick={onSelectProject ? () => onSelectProject(active ? null : project) : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 px-1 py-0.5 text-caption transition-opacity',
              onSelectProject && '[@media(pointer:coarse)]:min-h-11',
              dimmed && 'opacity-45',
            )}
            title={`${label} · ${sittings} · ${fmtDurationMsBlock(ms)}`}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color.stroke }} />
            <ProjectColorNameBlock project={project} className={cn('max-w-[12rem] truncate', active && 'font-semibold')}>{label}</ProjectColorNameBlock>
            <span className="tabular-nums text-foreground/70">{fmtDurationMsBlock(ms)}</span>
          </button>
        )
      })}
      {totals.length > 1 && (
        <span className="ml-auto inline-flex items-center gap-1.5 px-1 py-0.5 text-caption">
          <span className="text-muted-foreground">total</span>
          <span className="font-medium tabular-nums text-foreground/70">{fmtDurationMsBlock(totalMs)}</span>
        </span>
      )}
    </div>
  )
}
