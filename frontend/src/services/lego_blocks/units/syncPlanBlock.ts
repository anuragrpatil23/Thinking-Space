// The sync engine, the part that only thinks: what one piece of work is, what the
// ledger remembers of it, when it is due, and which pieces a request asks for.
//
// The unit of work is one dataset for one thing ("NVDA's prices"). The ledger
// keeps, per dataset, one entry per thing: when it last synced and what came
// of it, or when it last failed and why. Everything the engine does and
// everything a panel shows is read off those entries; no pass keeps a record
// of its own. The engine that runs the plan: syncEngineOrch.

export type SyncCadenceBlock =
  /** Once in each day, as the engine's `dayStart` counts days */
  | 'daily'
  /** Every six hours: something that changes through the day but must not be asked often */
  | 'six-hours'
  | 'weekly'
  | 'monthly'
  /** So many minutes after it last came in: something that must stay close to now */
  | { minutes: number }
  /** Never on its own: only when asked */
  | 'on-demand'

/**
 * The moment the current day began, for `daily`. Midnight for most data
 * (localDayStartBlock); data that settles at an hour (a market's close) says so
 * here, so it is fetched once after each settling and not twice over a weekend.
 */
export type SyncDayStartBlock = (now: Date) => Date

export const SYNC_DAY_MS_BLOCK = 24 * 60 * 60 * 1000

/** Midnight where the person is. */
export const localDayStartBlock: SyncDayStartBlock = now => new Date(now.getFullYear(), now.getMonth(), now.getDate())

/** Whether data with this cadence, last synced at `lastAt` (ms), is due at `now`. */
export function cadenceDueBlock(cadence: SyncCadenceBlock, lastAt: number, now: Date, dayStart: SyncDayStartBlock): boolean {
  if (cadence === 'on-demand') return false
  if (typeof cadence === 'object') return now.getTime() - lastAt >= cadence.minutes * 60_000
  if (cadence === 'six-hours') return now.getTime() - lastAt > 6 * 60 * 60 * 1000
  if (cadence === 'weekly') return now.getTime() - lastAt > 7 * SYNC_DAY_MS_BLOCK
  if (cadence === 'monthly') return now.getTime() - lastAt > 30 * SYNC_DAY_MS_BLOCK
  return lastAt < dayStart(now).getTime()
}

/** What a sync of one item came to. A failure is thrown, not returned. */
export type SyncOutcomeBlock =
  /** Something new was saved */
  | 'fetched'
  /** Asked; nothing newer than what is saved */
  | 'no-new'
  /** Not asked: what is saved is already current */
  | 'current'
  /** The source has nothing for this thing */
  | 'not-covered'

/** When something a source does not have is asked for again: after so many days, or only when the person asks. */
export type SyncAgainBlock = number | 'when-asked'

export interface SyncResultBlock<F extends object = object> {
  outcome: SyncOutcomeBlock
  /** "3 new days", "Sep 2026 report" */
  detail?: string
  /** What the sync learned about the thing, kept for every dataset to see */
  facts?: Partial<F>
  /** Not covered: when to ask again, if not in a month */
  again?: SyncAgainBlock
}

export interface SyncEntryBlock {
  /** The last sync that did not fail */
  okAt?: string
  outcome?: SyncOutcomeBlock
  again?: SyncAgainBlock
  detail?: string
  /** The last failure; cleared by the next sync that works */
  failedAt?: string
  error?: string
  /** What the source sent with it, word for word */
  raw?: string
  /** Failures in a row */
  fails?: number
  /** The failure needs you (a sign-in): not tried again on its own, only when you ask */
  waitsForYou?: boolean
  /** The dataset's version when this sync worked (see SyncDatasetPlanBlock.version) */
  version?: number
}

/** One dataset's ledger: id -> entry. A job (no thing) is filed under ''. */
export type SyncLedgerBlock = Record<string, SyncEntryBlock>

/** When an entry last heard anything, good or bad (ms). */
const entryTimeBlock = (entry: SyncEntryBlock): number =>
  Math.max(...[entry.okAt, entry.failedAt].map(at => (at ? Date.parse(at) || 0 : 0)))

/**
 * Two records of one item (two devices, or memory and disk) as one: the later word stands, and
 * the last sync that worked is never forgotten because the other device had only a failure to tell.
 */
export function mergeEntriesBlock(a: SyncEntryBlock, b: SyncEntryBlock): SyncEntryBlock {
  const [later, earlier] = entryTimeBlock(b) > entryTimeBlock(a) ? [b, a] : [a, b]
  if (!earlier.okAt || (later.okAt && later.okAt >= earlier.okAt)) return later
  const { okAt: _o, outcome: _u, detail: _d, version: _v, again: _a, ...failure } = later
  return {
    okAt: earlier.okAt,
    ...(earlier.outcome ? { outcome: earlier.outcome } : {}),
    ...(earlier.detail ? { detail: earlier.detail } : {}),
    ...(earlier.version ? { version: earlier.version } : {}),
    ...(earlier.again ? { again: earlier.again } : {}),
    ...failure,
  }
}

export function mergeLedgersBlock(a: SyncLedgerBlock, b: SyncLedgerBlock): SyncLedgerBlock {
  const all = { ...a }
  for (const [id, entry] of Object.entries(b)) all[id] = all[id] ? mergeEntriesBlock(all[id], entry) : entry
  return all
}

/** One thing a tab keeps data about: a company, a city, a feed. */
export interface SyncThingBlock<F extends object = object> {
  /** Its name in the ledger ("NVDA"); never '' (that is a job's) */
  id: string
  /** What people call it, when its id is not that */
  label?: string
  /**
   * False for a thing that is only watched, beside the person's own (the rest of a market beside
   * the companies they hold). Leave it out when there is one list: everything is theirs.
   */
  yours?: boolean
  /** Synced like the rest, but not counted or shown among them (a market line beside companies) */
  uncounted?: boolean
  /** What syncs have learned about it (SyncResultBlock.facts) */
  facts?: F
}

/** Whether a thing is one of the person's own. */
export const isYoursBlock = (thing: SyncThingBlock): boolean => thing.yours !== false

/** What the planner needs to know of a dataset. */
export interface SyncDatasetPlanBlock<T extends SyncThingBlock = SyncThingBlock> {
  id: string
  cadence: SyncCadenceBlock
  /** Lower goes first */
  order: number
  /** One piece of work about no thing */
  job?: boolean
  /**
   * A job about the person's own account: it comes with a sync of theirs too,
   * and Sync now always runs it, whatever its cadence, so what just changed shows.
   */
  mine?: boolean
  /** A job that is simply one of the person's own kinds of data, taken in its order among them (a tab with one list) */
  yours?: boolean
  /**
   * Raised when what the dataset writes changes (a new file, a new column): every
   * thing synced under an older version is due at the next check, whatever its
   * cadence. The ledger cannot see a code change; this is the lever that can.
   */
  version?: number
  covers(thing: T): boolean
}

export interface SyncItemBlock {
  key: string
  dataset: string
  /** '' for a job */
  id: string
  yours: boolean
}

export type SyncScopeBlock = 'yours' | 'everyone'

export interface SyncAskBlock {
  scope: SyncScopeBlock
  /**
   * due: only what is due (the automatic check).
   * now: what is due, what failed, and everything that is on demand (Sync now).
   * force: everything, due or not (a dataset's own Run).
   */
  mode: 'due' | 'now' | 'force'
  /** Only these datasets */
  datasets?: string[]
  /** Only these things */
  ids?: string[]
}

export const syncKeyBlock = (dataset: string, id: string) => `${dataset}|${id}`

const RETRY_AFTER_MS = 30 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const QUICK_RETRIES = 3
const NOT_COVERED_RECHECK_MS = 30 * SYNC_DAY_MS_BLOCK

/** Whether the entry's last attempt failed (and nothing has worked since). */
export function entryFailingBlock(entry: SyncEntryBlock | undefined): boolean {
  return Boolean(entry?.failedAt && (!entry.okAt || entry.failedAt > entry.okAt))
}

/** The source has nothing for it, by its last answer, and it is not time to ask again. */
export function nothingThereBlock(entry: SyncEntryBlock | undefined, now: Date): boolean {
  if (!entry?.okAt || entry.outcome !== 'not-covered' || entryFailingBlock(entry)) return false
  if (entry.again === 'when-asked') return true
  return now.getTime() - Date.parse(entry.okAt) <= (entry.again ? entry.again * SYNC_DAY_MS_BLOCK : NOT_COVERED_RECHECK_MS)
}

/**
 * Whether an item should run on its own now.
 * A failure is tried again after half an hour, three times; after that once per
 * day, so a source that is down is not asked all day. Data that must stay close to
 * now (`minutes`) is tried again at its own pace, and after three times once an hour. A thing the
 * source does not cover is asked again after a month, or when the dataset said.
 */
export function entryDueBlock(entry: SyncEntryBlock | undefined, cadence: SyncCadenceBlock, now: Date, dayStart: SyncDayStartBlock, version = 0): boolean {
  if (cadence === 'on-demand') return false
  if (!entry) return true
  // Synced before the dataset changed what it writes: due again (a failing one keeps its own pace)
  if (!entryFailingBlock(entry) && entry.outcome !== 'not-covered' && (entry.version ?? 0) < version) return true
  if (entryFailingBlock(entry)) {
    if (entry.waitsForYou) return false
    const failedAt = Date.parse(entry.failedAt!)
    if (typeof cadence === 'object') {
      const own = cadence.minutes * 60_000
      return now.getTime() - failedAt >= ((entry.fails ?? 1) < QUICK_RETRIES ? Math.min(own, RETRY_AFTER_MS) : Math.max(own, HOUR_MS))
    }
    if ((entry.fails ?? 1) < QUICK_RETRIES) return now.getTime() - failedAt >= RETRY_AFTER_MS
    return failedAt < dayStart(now).getTime()
  }
  const okAt = entry.okAt ? Date.parse(entry.okAt) : NaN
  if (!Number.isFinite(okAt)) return true
  if (entry.outcome === 'not-covered') return !nothingThereBlock(entry, now)
  return cadenceDueBlock(cadence, okAt, now, dayStart)
}

export function recordResultBlock(result: SyncResultBlock, at: string, version = 0): SyncEntryBlock {
  return { okAt: at, outcome: result.outcome, ...(result.detail ? { detail: result.detail } : {}), ...(result.again ? { again: result.again } : {}), ...(version ? { version } : {}) }
}

/** A failure keeps what last worked: the panel still says when the data is from. */
export function recordFailureBlock(entry: SyncEntryBlock | undefined, error: string, at: string, waitsForYou = false, raw?: string): SyncEntryBlock {
  const { waitsForYou: _was, raw: _raw, ...rest } = entry ?? {}
  return { ...rest, failedAt: at, error, ...(raw ? { raw } : {}), fails: (entryFailingBlock(entry) ? entry?.fails ?? 1 : 0) + 1, ...(waitsForYou ? { waitsForYou } : {}) }
}

/** The items a request asks for: yours first, then by dataset order, then A to Z. */
export function planBlock<T extends SyncThingBlock>(
  datasets: SyncDatasetPlanBlock<T>[],
  things: T[],
  ledgers: Record<string, SyncLedgerBlock | undefined>,
  ask: SyncAskBlock,
  now: Date,
  dayStart: SyncDayStartBlock,
): SyncItemBlock[] {
  const only = ask.ids ? new Set(ask.ids) : null
  const wanted = (entry: SyncEntryBlock | undefined, cadence: SyncCadenceBlock, version?: number) =>
    // Only named by itself is what waits to be asked for asked again: not with a whole list
    (ask.mode === 'force' && (only !== null || entry?.again !== 'when-asked' || !nothingThereBlock(entry, now)))
    || entryDueBlock(entry, cadence, now, dayStart, version)
    || (ask.mode === 'now' && ((cadence === 'on-demand' && !nothingThereBlock(entry, now)) || entryFailingBlock(entry)))
  const items: Array<SyncItemBlock & { order: number }> = []
  for (const d of datasets) {
    if (ask.datasets && !ask.datasets.includes(d.id)) continue
    const ledger = ledgers[d.id] ?? {}
    if (d.job) {
      // A job is about no thing: it comes with everyone, or when named; one about your account comes with yours too
      const asked = ask.scope === 'everyone' || ask.datasets || d.mine || d.yours
      const due = (d.mine && ask.mode === 'now') || wanted(ledger[''], d.cadence, d.version)
      if (asked && !only && due) {
        items.push({ key: syncKeyBlock(d.id, ''), dataset: d.id, id: '', yours: Boolean(d.mine || d.yours), order: d.order })
      }
      continue
    }
    for (const c of things) {
      if (ask.scope === 'yours' && !isYoursBlock(c)) continue
      if (only && !only.has(c.id)) continue
      if (!d.covers(c) || !wanted(ledger[c.id], d.cadence, d.version)) continue
      items.push({ key: syncKeyBlock(d.id, c.id), dataset: d.id, id: c.id, yours: isYoursBlock(c), order: d.order })
    }
  }
  return items
    .sort((a, b) => Number(b.yours) - Number(a.yours) || a.order - b.order || a.id.localeCompare(b.id))
    .map(({ order: _order, ...item }) => item)
}

export interface SyncTallyBlock {
  /** Things the dataset covers */
  total: number
  /** Synced and not due */
  fresh: number
  due: number
  /** Last attempt failed */
  failed: number
  /** The newest sync that worked */
  lastAt: string | null
}

/** Where a dataset stands across a set of things; one its source has nothing for is not among them. */
export function tallyBlock<T extends SyncThingBlock>(dataset: SyncDatasetPlanBlock<T>, things: T[], ledger: SyncLedgerBlock | undefined, now: Date, dayStart: SyncDayStartBlock): SyncTallyBlock {
  const tally: SyncTallyBlock = { total: 0, fresh: 0, due: 0, failed: 0, lastAt: null }
  const count = (entry: SyncEntryBlock | undefined) => {
    tally.total += 1
    if (entry?.okAt && (!tally.lastAt || entry.okAt > tally.lastAt)) tally.lastAt = entry.okAt
    if (entryFailingBlock(entry)) tally.failed += 1
    else if (entryDueBlock(entry, dataset.cadence, now, dayStart, dataset.version)) tally.due += 1
    else if (entry) tally.fresh += 1
  }
  if (dataset.job) count(ledger?.[''])
  else for (const c of things) if (dataset.covers(c) && !nothingThereBlock(ledger?.[c.id], now)) count(ledger?.[c.id])
  return tally
}
