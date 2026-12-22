// A tab that fetches by itself: what a tab says, and the sync it gets for it.
//
//   export const weatherSync = defineTabSyncOrch({
//     tab: 'weather',
//     words: { things: ['city', 'cities'] },
//     things: async () => (await loadTabRecordsOrch(cities)).records,
//     data: [{ id: 'forecast', label: 'Forecast', about: '…', site: 'api.open-meteo.com',
//              every: 'six-hours', update: async (city) => { …save it… } }],
//   })
//
// Everything else is the engine's (syncEngineOrch): what is due, one request at a time per
// site across the whole app, retries, failures, progress, Stop, and the records, kept in the
// vault at personal-tabs/<tab>/sync so a second device does not fetch the same thing again.

import { getVaultFS, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { createSyncStoreBlock, deviceSyncShelfBlock, vaultSyncShelfBlock } from '@/services/lego_blocks/integrations/syncStoreBlock'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import type { BackgroundSyncBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'
import {
  localDayStartBlock,
  type SyncAskBlock,
  type SyncCadenceBlock,
  type SyncDayStartBlock,
  type SyncResultBlock,
  type SyncScopeBlock,
  type SyncThingBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { isTabNameBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { createSyncEngineOrch, type SyncEngineDepsBlock, type SyncSnapshotBlock } from './syncEngineOrch'
import { TAB_DATA_ROOT_ORCH, onTabDataChangedOrch } from './tabDataOrch'

/** What a tab keeps up to date: its records and things fit as they are. */
export interface TabSyncThingBlock {
  id: string
  title?: string
  label?: string
  /** With `words.lists`: false for one that is only watched */
  yours?: boolean
}

/** How the tab speaks of its sync; the rest of the sentences are the same in every tab. */
export interface TabSyncWordsBlock {
  /** One and many of what is kept up to date: ['city', 'cities'] */
  things: [string, string]
  daily?: string
  runs?: string
  lists?: { yours: string; everyone: string }
}

export interface TabSyncFetchBlock {
  /** Ends when the person stops the sync, or it took too long */
  signal: AbortSignal
  /** Someone asked for it just now: it may do what needs them (a sign-in) */
  byHand: boolean
}

/** What came of it: nothing to say (saved), a few words ("3 new days"), or the outcome in full. */
export type TabSyncAnswerBlock = void | string | SyncResultBlock

interface TabSyncDataBaseBlock {
  /** Names its record's file: lowercase letters, digits and dashes. Do not change it later. */
  id: string
  label: string
  /** One line: what it keeps */
  about: string
  /** The site it asks ("api.open-meteo.com"). One request at a time to a site, whichever tab asks. */
  site: string
  every: SyncCadenceBlock
  /** The rest a site gets after each answer; half a second when left out */
  paceMs?: number
  /** Give up on one fetch after this long; five minutes when left out */
  limitMs?: number
  /** Kinds of data that must be in first, for the same thing */
  needs?: string[]
  /** Raise it when what is saved changes shape: everything is fetched once more */
  version?: number
  /** Works in a browser and on a phone too, not only in the desktop app (the site lets web pages read it) */
  anywhere?: boolean
  /** False when it cannot be fetched here at all (a program is missing) */
  available?(): boolean
}

/** Fetched for each thing. */
export interface TabSyncEachBlock<T> extends TabSyncDataBaseBlock {
  job?: undefined
  /** Leave out the things it is not for */
  covers?(thing: T): boolean
  /** Bring it up to date: get it and save it. Throw when it failed. */
  update(thing: T, ctx: TabSyncFetchBlock): Promise<TabSyncAnswerBlock>
}

/** Fetched once, for no thing in particular (a feed, an account). */
export interface TabSyncJobBlock extends TabSyncDataBaseBlock {
  job: true
  update(ctx: TabSyncFetchBlock): Promise<TabSyncAnswerBlock>
}

export interface TabSyncDefinitionBlock<T extends TabSyncThingBlock> {
  /** The tab's id */
  tab: string
  /** What it is called where background work is named; the tab's id when left out */
  label?: string
  words: TabSyncWordsBlock
  /** What to keep up to date, read again before each check. Leave it out when everything is a job. */
  things?(): Promise<T[]>
  /** In the order they should come in */
  data: Array<TabSyncEachBlock<T> | TabSyncJobBlock>
  /** 'this-device' for what is only true on this computer (its folders); otherwise the vault */
  keep?: 'vault' | 'this-device'
  /** When a day begins, for data that settles at an hour; midnight when left out */
  dayStart?: SyncDayStartBlock
}

export interface TabSyncBlock extends BackgroundSyncBlock {
  words: TabSyncWordsBlock
  read(): SyncSnapshotBlock
  subscribe(listener: () => void): () => void
  /** The Sync button: what is due or failed; when nothing is, everything again. */
  syncNow(scope?: SyncScopeBlock): Promise<unknown>
  sync(ask: SyncAskBlock): Promise<unknown>
  stop(): void
  /** Something was added or removed: fetch what is new. The tab's own data hooks say this by themselves. */
  changed(): Promise<void>
  /** Told when a fetch saved something */
  onSaved(listener: (thingId: string, dataId: string) => void): () => void
}

type KeptBlock<T> = SyncThingBlock & { thing: T }

const PACE_MS = 500
const LIMIT_MS = 5 * 60_000
const CHECK_EVERY_MS = 10 * 60_000

function checkDefinition(def: TabSyncDefinitionBlock<never>): void {
  const wrong = (why: string) => { throw new Error(`The sync of "${def.tab}": ${why}`) }
  if (!isTabNameBlock(def.tab)) wrong('the tab id must be lowercase letters, digits and dashes.')
  const byId = new Map(def.data.map(d => [d.id, d]))
  if (def.data.length === 0) wrong('it needs at least one kind of data.')
  if (byId.size !== def.data.length) wrong('two kinds of data have the same id.')
  for (const d of def.data) {
    if (!isTabNameBlock(d.id)) wrong(`"${d.id}" must be lowercase letters, digits and dashes.`)
    if (!d.site.trim()) wrong(`"${d.id}" must name the site it asks.`)
    if (typeof d.every === 'object' && !(d.every.minutes >= 1)) wrong(`"${d.id}" must leave at least a minute between fetches.`)
    if (!d.job && !def.things) wrong(`"${d.id}" is fetched for each thing, but there is no \`things\`. If it is fetched once, say \`job: true\`.`)
    for (const need of d.needs ?? []) {
      const other = byId.get(need)
      if (!other) wrong(`"${d.id}" needs "${need}", which is not there.`)
      else if (Boolean(other.job) !== Boolean(d.job)) wrong(`"${d.id}" needs "${need}", but only one of them is a job.`)
    }
    // A circle would leave every item in it waiting for ever
    const seen = new Set<string>()
    const next = [...(d.needs ?? [])]
    while (next.length > 0) {
      const id = next.pop() as string
      if (id === d.id) wrong(`"${d.id}" ends up needing itself.`)
      if (!seen.has(id)) { seen.add(id); next.push(...(byId.get(id)?.needs ?? [])) }
    }
  }
}

function checkThings(tab: string, things: TabSyncThingBlock[]): void {
  const ids = new Set(things.map(t => t.id))
  if (ids.has('') || things.some(t => typeof t.id !== 'string')) throw new Error(`Something ${tab} keeps up to date has no id`)
  if (ids.size !== things.length) throw new Error(`Two things ${tab} keeps up to date have the same id`)
}

const answerBlock = (answer: TabSyncAnswerBlock): SyncResultBlock =>
  typeof answer === 'object' ? answer : { outcome: 'fetched', ...(answer ? { detail: answer } : {}) }

/** Declare a tab's sync, once, at the top of a file of its own (tab.tsx loads that file for the background). */
export function defineTabSyncOrch<T extends TabSyncThingBlock = TabSyncThingBlock>(
  def: TabSyncDefinitionBlock<T>,
  /** For tests */
  instead: Partial<SyncEngineDepsBlock<KeptBlock<T>>> = {},
): TabSyncBlock {
  checkDefinition(def as unknown as TabSyncDefinitionBlock<never>)
  const label = def.label ?? def.tab
  const onDevice = def.keep === 'this-device'
  const shelf = onDevice ? deviceSyncShelfBlock(`ltm:tab-sync:${def.tab}`) : vaultSyncShelfBlock(() => `${TAB_DATA_ROOT_ORCH}/${def.tab}/sync`)
  const minutes = def.data.flatMap(d => (typeof d.every === 'object' ? [d.every.minutes * 60_000] : []))

  const engine = createSyncEngineOrch<KeptBlock<T>>({
    label: `${label} sync`,
    dayStart: def.dayStart ?? localDayStartBlock,
    roster: async () => {
      const things = await def.things?.() ?? []
      checkThings(def.tab, things)
      return things.map(thing => ({ id: thing.id, label: thing.label ?? thing.title ?? thing.id, thing, ...(thing.yours === false ? { yours: false } : {}) }))
    },
    now: () => new Date(),
    root: async () => {
      try { getVaultFS() } catch { return onDevice ? 'device' : null }
      return getStoredVaultRoot() || (onDevice ? 'device' : null)
    },
    store: createSyncStoreBlock(shelf),
    online: () => navigator.onLine,
    checkEveryMs: Math.min(CHECK_EVERY_MS, ...minutes),
    activity: name => startActivity({ kind: 'generic', channel: 'ambient', label: name }),
    ...instead,
  })
  def.data.forEach((d, order) => {
    engine.registerDataset({
      id: d.id,
      label: d.label,
      about: d.about.replace(/\.$/, ''),
      lane: d.site,
      cadence: d.every,
      order,
      paceMs: d.paceMs ?? PACE_MS,
      limitMs: d.limitMs ?? LIMIT_MS,
      ...(d.needs ? { needs: d.needs } : {}),
      ...(d.version ? { version: d.version } : {}),
      ...(d.job ? { job: true, yours: !def.words.lists } : {}),
      covers: kept => !d.job && (d.covers?.(kept.thing) ?? true),
      available: () => (Boolean(d.anywhere) || isElectron()) && (d.available?.() ?? true),
      sync: async (kept, { signal, byHand }) =>
        answerBlock(d.job ? await d.update({ signal, byHand }) : await d.update((kept as KeptBlock<T>).thing, { signal, byHand })),
    })
  })

  return {
    id: def.tab,
    label,
    words: def.words,
    read: engine.read,
    subscribe: engine.subscribe,
    syncDue: engine.syncDue,
    refresh: () => engine.syncNow(def.words.lists ? 'yours' : 'everyone'),
    async syncNow(scope = def.words.lists ? 'yours' : 'everyone') {
      const asked = await engine.syncNow(scope)
      // Pressed with everything fresh: the person wants it fetched, not to be told it was
      return Object.keys(asked).length > 0 || engine.read().run ? asked : engine.sync({ scope, mode: 'force' })
    },
    sync: engine.sync,
    stop: engine.stop,
    changed: engine.changed,
    onSaved: engine.onSaved,
  }
}

/** While a tab is open: a thing added or removed in it is taken in at once. */
export function followTabSyncOrch(sync: TabSyncBlock): () => void {
  return onTabDataChangedOrch((tab) => { if (tab === sync.id) void sync.changed() })
}
