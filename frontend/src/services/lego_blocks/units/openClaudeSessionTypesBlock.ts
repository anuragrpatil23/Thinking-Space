// What the desktop app answers about the Claude Code sessions open on this Mac.
// The same shapes as electron/src/lego_blocks/claudeSessionTabsBlock.ts, which
// finds them: change both together.

export interface OpenClaudeSessionBlock {
  id: string
  name: string
  /** False when Claude Code made the name up from the folder; it says nothing then. */
  isNamed: boolean
  folder: string
  /** The repository this folder is a git worktree of; absent or null when it is none. */
  worktreeOf?: string | null
  /** Null when Claude Code does not say. */
  state: 'busy' | 'waiting' | 'quiet' | null
  /** What it is stuck on, in Claude Code's words ("permission prompt"). */
  waitingFor: string | null
  /** Since when it is in that state. */
  since: string | null
  /** It runs without a tab of its own. */
  isBackground: boolean
}

/** What showing a session did: its tab was brought forward, or a new one was opened for it. */
export type ClaudeSessionShownBlock = 'went-to-tab' | 'opened-tab'
export type ClaudeSessionTabsAnswerBlock<T> = { ok: true; value: T } | { ok: false; message: string }
