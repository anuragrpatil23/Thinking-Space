// How many sittings: the one count, and the one explanation, for every place in AI activity that says a number of them.

import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { baseSessionIdBlock } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

export const SITTING_TITLE_BLOCK = 'A sitting is one stretch of work with a session. A new one starts after an hour of silence, or when an agent takes over.'

const SHORTEST_WORDLESS_MS = 60_000

/** One of the person's with not one word of theirs and under a minute long is no sitting: "/usage" asked, or a session only opened. */
function isSitting(session: ParsedSession): boolean {
  if (session.actor === 'agent' || (session.activeDurationMs ?? 0) >= SHORTEST_WORDLESS_MS) return true
  if (Date.parse(session.endedIso ?? session.startedIso) - Date.parse(session.startedIso) >= SHORTEST_WORDLESS_MS) return true
  // Only a transcript says when they wrote; of any other file its messages say that they did.
  return session.path.startsWith('native/') ? Boolean(session.said?.length) : session.userMsgCount > 0
}

export const countSittingsBlock = (sessions: readonly ParsedSession[]): number => sessions.filter(isSitting).length

/** "385 sittings" */
export const sittingWordsBlock = (sessions: readonly ParsedSession[]): string => formatTabCountBlock(countSittingsBlock(sessions), 'sitting')

/** What a sitting is, and in how many sessions these were. */
export function sittingsTitleBlock(sessions: readonly ParsedSession[]): string {
  const sittings = sessions.filter(isSitting)
  return `${SITTING_TITLE_BLOCK} ${sittings.length.toLocaleString('en-US')} in ${formatTabCountBlock(new Set(sittings.map(baseSessionIdBlock)).size, 'session')}.`
}
