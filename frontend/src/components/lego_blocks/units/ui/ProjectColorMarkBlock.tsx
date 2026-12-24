import type { CSSProperties, ReactNode } from 'react'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { cn } from '@/lib/utils'
import { projectKeyByNameBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

/** Both shades of a project's colour, for a class to choose from. */
function shadesOf(project: string): CSSProperties {
  const key = projectKeyByNameBlock(project)
  return { '--project-light': getProjectColor(key).stroke, '--project-dark': getProjectColor(key, true).stroke } as CSSProperties
}

/**
 * A small square in a project's own colour: the one the person picked, else its
 * own from the palette, as its folder in the explorer and the charts of AI
 * Activity have it. `className` and `width` make it a bar. `project` is its key
 * or its name.
 */
export function ProjectColorMarkBlock({ project, width, className }: { project: string; width?: string; className?: string }) {
  return <span aria-hidden className={cn('block h-2 w-2 shrink-0 rounded-[2.5px] bg-[var(--project-light)] dark:bg-[var(--project-dark)]', className)} style={{ ...shadesOf(project), width }} />
}

/** A project's name in its colour, or an amount of its own, made only as dark or as light as it takes to be read as text (themes/tones.css). The only place that colours one: a plain `stroke` as text was pale yellow on light grey. */
export function ProjectColorNameBlock({ project, className, title, children }: { project: string; className?: string; title?: string; children: ReactNode }) {
  return <span title={title} style={shadesOf(project)} className={cn('ltm-project-name', className)}>{children}</span>
}

/** A part of a page that belongs to one project, on a wash of its colour. */
export function ProjectColorAreaBlock({ project, className, children }: { project: string; className?: string; children: ReactNode }) {
  return (
    <section style={shadesOf(project)} className={cn('rounded-xl bg-[color-mix(in_srgb,var(--project-light)_7%,transparent)] dark:bg-[color-mix(in_srgb,var(--project-dark)_9%,transparent)]', className)}>
      {children}
    </section>
  )
}
