import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import type { ProjectKindBlock } from '@/services/lego_blocks/units/projectKindBlock'

/** A project as its form holds it: lists as text, one entry a line. */
export interface ProjectDraftBlock {
  name: string
  key: string
  mission: string
  description: string
  /** One entry per line — the plainest editor for a list that is usually 1-3
   *  entries and is occasionally pasted in from a terminal. */
  rootsText: string
  aliasesText: string
  group: string
  color: string
  kind: ProjectKindBlock
}

function linesToText(values: string[]): string {
  return values.join('\n')
}

function textToLines(text: string): string[] {
  return text.split('\n').map(line => line.trim()).filter(Boolean)
}

export function projectDraftBlock(project: ProjectBlock): ProjectDraftBlock {
  return {
    name: project.name,
    key: project.key,
    mission: project.mission,
    description: project.description,
    rootsText: linesToText(project.roots),
    aliasesText: linesToText(project.aliases),
    group: project.group,
    color: project.color,
    kind: project.kind,
  }
}

export function projectDraftDiffersBlock(project: ProjectBlock, draft: ProjectDraftBlock): boolean {
  return (
    draft.name !== project.name ||
    draft.key !== project.key ||
    draft.mission !== project.mission ||
    draft.description !== project.description ||
    draft.rootsText !== linesToText(project.roots) ||
    draft.aliasesText !== linesToText(project.aliases) ||
    draft.group !== project.group ||
    draft.color !== project.color ||
    draft.kind !== project.kind
  )
}

/** What the form says, as the project file keeps it. */
export function projectFromDraftBlock({ rootsText, aliasesText, ...draft }: ProjectDraftBlock) {
  return { ...draft, roots: textToLines(rootsText), aliases: textToLines(aliasesText) }
}
