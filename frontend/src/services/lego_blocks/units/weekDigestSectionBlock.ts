// One stretch of days of "What you worked on": its sessions, and the time of the whole, of each
// project and of each line, all by one rule (workedSpansBlock). Pure.
import { inDaysBlock } from '@/services/lego_blocks/units/aiActivityFiguresBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { mergedDurationMsBlock, projectDigestBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { daysOfWindowBlock, type WeekDigestWindowBlock } from '@/services/lego_blocks/units/weekDigestWindowsBlock'

/** Parts that together are this much more than their whole ran at the same time, and were not only rounded. */
const SIDE_BY_SIDE_MS = 60_000

/** A bucket in brackets is noise, no project. */
const isProject = ({ project }: ActivityChain) => !(project.startsWith('[') && project.endsWith(']'))

/** The time of each group of sessions, the longest first. */
export function timeByBlock(chains: ReadonlyArray<ActivityChain>, groupOf: (chain: ActivityChain) => string): Array<[string, number]> {
  const groups = new Map<string, ActivityChain[]>()
  for (const chain of chains) {
    const group = groups.get(groupOf(chain))
    if (group) group.push(chain)
    else groups.set(groupOf(chain), [chain])
  }
  return [...groups].map(([name, group]): [string, number] => [name, mergedDurationMsBlock(group)]).sort((a, b) => b[1] - a[1])
}

export type WeekDigestSectionBlock = ReturnType<typeof weekDigestSectionBlock>

/** A sitting is on the day it began in, and that day runs from waking up to waking up, as everywhere (wakingDayBlock). */
export function weekDigestSectionBlock(window: WeekDigestWindowBlock, all: ReadonlyArray<ActivityChain>) {
  const isHere = inDaysBlock(window)
  const chains = all.filter(chain => isProject(chain) && isHere(chain.startedIso))
  const totalMs = mergedDurationMsBlock(chains)
  return {
    ...window,
    chains,
    projects: projectDigestBlock(chains),
    msgs: chains.reduce((sum, chain) => sum + chain.msgCount, 0),
    totalMs,
    /** Some of it ran at the same time, so that lines can add up to more than what they are a part of. */
    isSideBySide: chains.reduce((sum, chain) => sum + mergedDurationMsBlock([chain]), 0) - totalMs >= SIDE_BY_SIDE_MS,
    days: daysOfWindowBlock(window),
  }
}
