import type { ClaudeShownFileBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'

// What a Claude Code session showed the person. The app's main process finds
// it and reads the pictures (docs/contracts/SECURITY.md).

/** One shown file, with its place in the order they came: what "number 3" means. */
export interface SessionShownFileBlock extends ClaudeShownFileBlock { number: number }

export const canSeeShownFilesOrch = (): boolean => Boolean(window.electronAPI?.claudeSessionsShownFiles)

/** Newest first. */
export async function listSessionShownFilesOrch(sessionId: string): Promise<SessionShownFileBlock[]> {
  const answer = await window.electronAPI?.claudeSessionsShownFiles?.(sessionId)
  if (!answer) return []
  if (!answer.ok) throw new Error(answer.message)
  return answer.value.map((file, index) => ({ ...file, number: index + 1 })).reverse()
}

/** An address for an `<img>`. */
export async function readSessionShownPictureOrch(sessionId: string, key: string): Promise<string> {
  const answer = await window.electronAPI?.claudeSessionsShownPicture?.(sessionId, key)
  if (!answer) throw new Error('Pictures a session showed can be seen in the desktop app only.')
  if (!answer.ok) throw new Error(answer.message)
  return answer.value
}
