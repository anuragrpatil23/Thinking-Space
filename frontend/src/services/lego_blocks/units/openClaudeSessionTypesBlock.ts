// What the desktop app answers about the Claude Code sessions open on this Mac.
// The same shapes as electron/src/lego_blocks/claudeSessionTabsBlock.ts, which
// finds them: change both together.

import type { ClaudeSessionStartInputBlock } from './claudeSessionStartTypesBlock'
import type { ThreadRoundsApiBlock } from './threadRoundTypesBlock'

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
  /** When the usage limit resets that stopped it in the middle of its work; absent or null when none did, or it has gone on since. */
  limitResetsAt?: string | null
  /** Until when what it knows is still kept, so that going on with it costs little; absent or null when it is at work, or not known. */
  warmUntil?: string | null
  /** It runs without a tab of its own. */
  isBackground: boolean
  /** The ids it had before it was moved to the background, where a tab still says so. */
  was?: string[]
}

/** An iTerm tab where a session has ended and only an idle shell is left; from leftTerminalTabsBlock.ts, change both together. */
export interface LeftTerminalTabBlock {
  /** iTerm's own id of it. */
  id: string
  /** The title the session gave it; null when the shell has written over that. */
  title: string | null
  folder: string
  /** Its place in its window, counted from 1. */
  place: number
  /** The conversation of that title in that folder, the latest when there are several. */
  session: { id: string; lastActiveAt: string } | null
}

/** A conversation such a tab can have held; its title is null when it has none. */
export interface LeftTabChoiceBlock { id: string; title: string | null; lastActiveAt: string }

/** What an idle session would leave behind if it were closed; from claudeSessionLeftoversBlock.ts, change both together. */
export interface ClaudeSessionLeftoversBlock {
  /** Files not committed; null when that could not be found out. */
  unsavedFiles: number | null
  /** Commits neither on the main branch nor on that of the session that started it; null when that could not be found out. */
  unmergedCommits: number | null
  /** A command it started still runs. */
  isRunning: boolean
  /** Of it and all it started. */
  memoryMb: number | null
}

/** What showing a session did: its tab was brought forward, or a new one was opened for it. */
export type ClaudeSessionShownBlock = 'went-to-tab' | 'opened-tab'
/** What starting one did; it is gone to when one of that name is open already. */
export type ClaudeSessionStartedBlock = ClaudeSessionShownBlock | 'cancelled'
/** What storing one did: it ended, and `tab-stays` when its iTerm tab could not be closed too. */
export type ClaudeSessionStoredBlock = 'stored' | 'tab-stays' | 'cancelled'
export type ClaudeSessionTabsAnswerBlock<T> = { ok: true; value: T } | { ok: false; message: string }

/** A file a session showed the person; from claudeShownFilesBlock.ts, change both together. */
export interface ClaudeShownFileBlock {
  key: string
  name: string
  /** What the session said about it; files shown together share it. */
  caption: string | null
  at: string
  /** It is a picture, and still there to look at. */
  canShow: boolean
}

/** What the desktop app offers a page about them; absent on the web and on iPhone. */
export interface ClaudeSessionsApiBlock extends ThreadRoundsApiBlock {
  claudeSessionsList?(): Promise<ClaudeSessionTabsAnswerBlock<OpenClaudeSessionBlock[]>>
  claudeSessionsLeftovers?(): Promise<ClaudeSessionTabsAnswerBlock<Record<string, ClaudeSessionLeftoversBlock>>>
  claudeSessionsShow?(id: string): Promise<ClaudeSessionTabsAnswerBlock<ClaudeSessionShownBlock>>
  claudeSessionsLeftTabs?(): Promise<ClaudeSessionTabsAnswerBlock<LeftTerminalTabBlock[]>>
  claudeSessionsShowLeftTab?(id: string): Promise<ClaudeSessionTabsAnswerBlock<ClaudeSessionShownBlock>>
  claudeSessionsLeftTabChoices?(id: string): Promise<ClaudeSessionTabsAnswerBlock<LeftTabChoiceBlock[]>>
  claudeSessionsCloseLeftTab?(id: string): Promise<ClaudeSessionTabsAnswerBlock<'closed' | 'cancelled'>>
  claudeSessionsStore?(id: string, how?: 'store' | 'close'): Promise<ClaudeSessionTabsAnswerBlock<ClaudeSessionStoredBlock>>
  claudeSessionsStart?(input: ClaudeSessionStartInputBlock): Promise<ClaudeSessionTabsAnswerBlock<ClaudeSessionStartedBlock>>
  claudeSessionsShownFiles?(id: string): Promise<ClaudeSessionTabsAnswerBlock<ClaudeShownFileBlock[]>>
  claudeSessionsShownPicture?(id: string, key: string): Promise<ClaudeSessionTabsAnswerBlock<string>>
}
