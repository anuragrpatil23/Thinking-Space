// What `thinkspc` prints for the commands whose answer is read, not parsed:
// the words alone, in a terminal and out of it, since every session that runs
// one reads all of it. `--json` still gives everything.

import { tabCommandsBlock } from '../../src/services/lego_blocks/units/tabCommandBlock'
import type { CapabilityOutputMap } from '../../src/services/orchestrators/capabilityRegistryOrch'

type Listed = CapabilityOutputMap['ai_activity.undertakings.list']

const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** The groups of commands that all answer in words: `sessions`, and those the tabs bring. */
export const groupsInWords = (): string[] => ['sessions', ...tabCommandsBlock().map(({ group }) => group)]

/** Whether a command, as it was typed, answers in words unless JSON is asked for. */
export const answersInWords = (typed: readonly string[]): boolean =>
  groupsInWords().includes(typed[0]?.split('.')[0]) || /^(?:ai_activity\.undertakings\.list |skill[. ](?:get|file) |settings[. ]list |list )/.test(`${typed.slice(0, 2).join(' ')} `)

/** So Far's sections in their order, and under each its lines: key and title. */
function linesOf({ undertakings, sections, projects }: Listed): string {
  const lines = undertakings.map(({ record }) => record)
  const known = new Set(sections.map(({ key }) => key))
  const under = (heading: string, own: typeof lines): string[] => (own.length ? [heading, ...own.map(({ key, title }) => `  ${key}: ${title}`)] : [])
  const said = [
    ...sections.flatMap(({ key, title }) => under(`${title} (--section ${key})`, lines.filter(({ section }) => section === key))),
    ...under('In no section', lines.filter(({ section }) => !known.has(section))),
  ]
  return said.join('\n') || `No lines.${projects?.length ? ` These projects have sessions: ${projects.join(', ')}.` : ''}`
}

/** A command's own words, a skill's instructions or one of its files, a note as it is, or So Far's lines; null when the answer is none of these. */
export function plainAnswer(data: Record<string, unknown>): string | null {
  if (isWords(data.report)) return data.report
  if (isWords(data.instructions)) return data.instructions
  if (isWords(data.content) && isWords(data.path)) return data.content
  if (typeof data.raw === 'string' && typeof data.exists === 'boolean') return data.exists ? data.raw || 'The note is empty.' : `There is no note at ${data.path}.`
  if (data.node === null) return 'There is no such node.'
  if (Array.isArray(data.undertakings) && Array.isArray(data.sections)) return linesOf(data as unknown as Listed)
  return null
}
