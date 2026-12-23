import type { CSSProperties } from 'react'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { cn } from '@/lib/utils'

/**
 * A small mark in a project's own colour: the one the person picked, else its
 * own from the palette, as its folder in the explorer and the charts of AI
 * Activity have it. A dot, unless `className` and `width` make it a bar.
 */
export function ProjectColorMarkBlock({ project, width, className }: { project: string; width?: string; className?: string }) {
  const colors = { '--mark-light': getProjectColor(project).stroke, '--mark-dark': getProjectColor(project, true).stroke, width } as CSSProperties
  return <span aria-hidden className={cn('block h-2 w-2 shrink-0 rounded-full bg-[var(--mark-light)] dark:bg-[var(--mark-dark)]', className)} style={colors} />
}
