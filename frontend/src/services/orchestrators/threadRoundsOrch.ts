import type { ClaudeSessionTabsAnswerBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
import type { ThreadRoundBlock } from '@/services/lego_blocks/units/threadRoundTypesBlock'

// What sessions showed the person about a topic, kept on this Mac by a hook
// (`thinkspc threads round`). The app's main process reads it (docs/contracts/SECURITY.md).

const NOT_HERE = 'What a session showed can be seen in the desktop app only.'

async function valueOf<T>(asked: Promise<ClaudeSessionTabsAnswerBlock<T>> | undefined): Promise<T> {
  const answer = await asked
  if (!answer) throw new Error(NOT_HERE)
  if (!answer.ok) throw new Error(answer.message)
  return answer.value
}

export const canSeeThreadRoundsOrch = (): boolean => Boolean(window.electronAPI?.threadRoundsList)

/** Oldest first. */
export const listThreadRoundsOrch = (topic: number): Promise<ThreadRoundBlock[]> => valueOf(window.electronAPI?.threadRoundsList?.(topic))
/** When each topic had its latest one. */
export const latestThreadRoundsOrch = (): Promise<Record<number, string>> => valueOf(window.electronAPI?.threadRoundsLatest?.())
/** An address for an `<img>`. */
export const readThreadRoundPictureOrch = (topic: number, id: string, index: number): Promise<string> => valueOf(window.electronAPI?.threadRoundsPicture?.(topic, id, index))
/** In the person's browser; only from a click of theirs. */
export const openThreadRoundPageOrch = (topic: number, id: string, index: number): Promise<void> => valueOf(window.electronAPI?.threadRoundsOpenPage?.(topic, id, index))
