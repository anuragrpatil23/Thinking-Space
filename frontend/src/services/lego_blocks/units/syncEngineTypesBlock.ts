// The words the sync engine and its owners share: what a dataset is, what it can throw, and what the
// panel reads. The engine is services/orchestrators/syncEngineOrch.ts.

import type {
  SyncCadenceBlock,
  SyncDatasetPlanBlock,
  SyncItemBlock,
  SyncOutcomeBlock,
  SyncResultBlock,
  SyncTallyBlock,
  SyncThingBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'

export interface SyncDatasetBlock<T extends SyncThingBlock<F>, F extends object = object> extends SyncDatasetPlanBlock<T> {
  label: string
  /** One line: what it keeps */
  about: string
  /** The site it asks ("sec.gov"), or a name for what it uses ("library"). One item at a time, app-wide. */
  lane: string
  /** The pause after an item that asked the site */
  paceMs?: number
  /** Give up on one item after this long (30 minutes when left out): a fetch that never ends would hold its site for good */
  limitMs?: number
  /** Datasets that must be through for the same thing first */
  needs?: string[]
  available(): boolean
  /**
   * Bring one thing up to date (null for a job). Throw on failure. `byHand`: someone asked for it
   * just now (it may do what needs them, like a sign-in). `signal` ends when the item should.
   */
  sync(thing: T | null, ctx: { root: string; signal: AbortSignal; byHand: boolean }): Promise<SyncResultBlock<F>>
  /**
   * Write whatever was batched: after the dataset's last item, and now and then during a long run. Its
   * items are recorded as fetched only once this is through. Throws when it fails, and keeps the batch
   * for its next flush; the items are asked again.
   */
  flush?(root: string): Promise<void>
}

/** Thrown by a dataset when every item of its lane would fail the same way (not signed in). */
export class SyncLaneStopBlock extends Error {}

/**
 * Thrown by a dataset when the source answered but has nothing for this thing
 * (a fund has no analyst estimates, a foreign listing no SEC filings). Not a
 * failure: the item is recorded as not covered and asked again in a month.
 */
export class SyncNotCoveredError extends Error {}

/**
 * Thrown when the failure needs you (a sign-in that expired). The lane stops, and
 * the item is not tried again on its own: only once you ask, after signing in.
 */
export class SyncNeedsYouError extends Error {}

/**
 * Thrown when the source cannot be reached from here just now (a home server while away, a
 * cluster without its VPN). Nobody's failure: nothing is recorded, the lane waits for the next check.
 */
export class SyncAwayError extends Error {}

/** Everything sync covers; `yours` is the ids known to be in the person's lists. */
export type SyncRosterBlock<T extends SyncThingBlock> = (root: string, yours: Set<string>) => Promise<T[]>

export type SyncItemStateBlock = SyncOutcomeBlock | 'failed' | 'retrying' | 'postponed'

export interface SyncEventBlock {
  at: string
  dataset: string
  id: string
  state: SyncItemStateBlock
  detail?: string
  /** For one of the person's own things */
  yours: boolean
}

export interface SyncDatasetViewBlock {
  id: string
  label: string
  about: string
  cadence: SyncCadenceBlock
  available: boolean
  yours: SyncTallyBlock
  everyone: SyncTallyBlock
  /** Items of this dataset still waiting in the run */
  waiting: number
  /** Of those, the ones for the person's own things */
  waitingYours: number
  /** The thing being synced right now ('' for a job), or null */
  working: string | null
  failures: Array<{ id: string; error: string; at: string; yours: boolean }>
  /** Each of the person's things the dataset covers, A to Z, and where it stands: one mark each in the panel */
  cells: Array<{ id: string; state: SyncCellStateBlock }>
}

export type SyncCellStateBlock = 'fresh' | 'due' | 'failed' | 'working' | 'waiting' | 'never'

export interface SyncRunBlock {
  reason: 'auto' | 'user'
  startedAt: string
  total: number
  done: number
  failed: number
}

/** An item waiting its turn. `byHand`: a person asked for it. `again`: it goes after everything else. */
export type SyncQueuedBlock = SyncItemBlock & { byHand: boolean; again: boolean }

export interface SyncSnapshotBlock {
  /** The roster and ledgers have been read */
  ready: boolean
  /** Fetching is possible here (the desktop app) */
  canSync: boolean
  things: { yours: number; everyone: number }
  datasets: SyncDatasetViewBlock[]
  run: SyncRunBlock | null
  /** Things with something still to do in the run: yours, and everyone else */
  left: { yours: number; others: number }
  /** What each lane is on */
  working: Array<{ dataset: string; id: string }>
  /** What just happened, newest first */
  recent: SyncEventBlock[]
  /** Lanes that stopped early in the last run, and records that cannot be read, and why */
  notices: string[]
  /** Sources that could not be reached in the last run (SyncAwayError), in their own words */
  away: string[]
  /** Why nothing can be synced at all (the list of things cannot be read), or null */
  problem: string | null
  /** What things are called, for those whose id is not their name */
  names: Record<string, string>
}

/** An error in the words to show and to write down, without what the desktop's bridge puts before them. */
export const syncErrorTextBlock = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
