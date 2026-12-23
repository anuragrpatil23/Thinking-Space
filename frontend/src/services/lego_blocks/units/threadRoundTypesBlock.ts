// What the desktop app answers about the rounds of a topic kept on this Mac. The
// same shapes as electron/src/lego_blocks/threadRoundsStoreBlock.ts, which reads
// them: change both together.

import type { ClaudeSessionTabsAnswerBlock } from './openClaudeSessionTypesBlock'

/** What a session showed the person in its window, what it said, and what they answered there. */
export interface ThreadRoundBlock {
  id: string
  at: string
  /** The name the session goes by. */
  by: string
  says: string
  /** `other`: only its name is known, because it was gone or is of a kind that is not shown. */
  files: Array<{ name: string; kind: 'picture' | 'page' | 'other' }>
  answer: { at: string; text: string } | null
}

/** Absent on the web and on iPhone. */
export interface ThreadRoundsApiBlock {
  threadRoundsList?(topic: number): Promise<ClaudeSessionTabsAnswerBlock<ThreadRoundBlock[]>>
  threadRoundsLatest?(): Promise<ClaudeSessionTabsAnswerBlock<Record<number, string>>>
  threadRoundsPicture?(topic: number, id: string, index: number): Promise<ClaudeSessionTabsAnswerBlock<string>>
  threadRoundsOpenPage?(topic: number, id: string, index: number): Promise<ClaudeSessionTabsAnswerBlock<void>>
}
