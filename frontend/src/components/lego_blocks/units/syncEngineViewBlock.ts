// What a sync engine's state says to a person: one sentence, a row per kind of data, and what
// last came in. Pure (engine snapshot in, plain data for SyncLineBlock and SyncPanelBlock out),
// so every tab that syncs says the same things the same way. The words that differ from tab to
// tab (what the things are called, when it runs) are given.
import type { SyncDatasetViewBlock, SyncSnapshotBlock } from '@/services/orchestrators/syncEngineOrch'
import type { SyncCadenceBlock, SyncScopeBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import type { SyncNowhereBlock, SyncRecentGroupBlock, SyncRowBlock } from './ui/SyncPanelBlock'
import { syncWhenBlock, type SyncToneBlock } from './ui/SyncSheetPartsBlock'

export interface SyncWordsBlock {
  /** One and many of what is kept up to date: ['city', 'cities'] */
  things: [string, string]
  /** When a daily kind of data runs, if not simply "every day" ("after each trading day") */
  daily?: string
  /** When it all runs by itself, as a sentence */
  runs?: string
  /** For two lists, the person's own and the rest: what each is called. Left out, there is one list. */
  lists?: { yours: string; everyone: string }
}

const RECENT_SHOWN = 30

export const syncCountBlock = (n: number, [one, many]: [string, string]) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export function syncCadenceWordsBlock(cadence: SyncCadenceBlock, daily = 'every day'): string {
  if (typeof cadence === 'object') {
    const { minutes } = cadence
    if (minutes % 60 !== 0) return `every ${minutes} minutes`
    return minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`
  }
  return { daily, 'six-hours': 'every six hours', weekly: 'once a week', monthly: 'once a month', 'on-demand': 'only when you ask' }[cadence]
}

const runShareBlock = (snap: SyncSnapshotBlock) => (snap.run ? (snap.run.total > 0 ? snap.run.done / snap.run.total : 0) : null)

export interface SyncHeadlineBlock {
  text: string
  /** The same in the few words a sidebar has room for */
  short: string
  tone: SyncToneBlock
  sub: string
  /** Something of the person's own is being fetched */
  busy: boolean
  /** 0 to 1 of the run, or null */
  progress: number | null
}

/** How things stand: about the person's own things first; the rest catching up is said quietly. */
export function syncHeadlineBlock(snap: SyncSnapshotBlock, words: SyncWordsBlock): SyncHeadlineBlock {
  const [, many] = words.things
  // With one list, jobs (which are about no thing) count too; with two they are the other list's business
  const tallies = snap.datasets.map(d => (words.lists ? d.yours : d.everyone))
  const lastAt = tallies.map(t => t.lastAt).filter((x): x is string => Boolean(x)).sort().pop() ?? null
  const jobsLeft = !words.lists && snap.datasets.some(d => d.waiting > 0 || d.working !== null)
  const busy = Boolean(snap.run) && (snap.left.yours > 0 || jobsLeft)
  const runs = words.runs ?? 'Runs by itself when the app comes to the front.'
  const sub = busy ? (snap.left.yours > 0 ? `${syncCountBlock(snap.left.yours, words.things)} to go` : 'Almost done')
    : snap.run && words.lists ? `${words.lists.everyone} is catching up in the background: ${snap.left.others.toLocaleString()} to go`
      : !snap.canSync ? 'Fetching happens in the desktop app'
        : lastAt ? `Last synced ${syncWhenBlock(lastAt)}. ${runs}` : runs
  const say = (text: string, short: string, tone: SyncToneBlock): SyncHeadlineBlock => ({ text, short, tone, sub, busy, progress: runShareBlock(snap) })

  if (snap.problem) return { ...say(`Your ${many} cannot be read, so nothing is fetched`, 'Cannot sync', 'bad'), sub: snap.problem }
  if (busy) return say(`Syncing your ${many}`, 'Syncing', 'busy')
  const failed = tallies.reduce((n, t) => n + t.failed, 0)
  if (failed > 0) return say(`${failed} didn't update`, `${failed} didn't update`, 'bad')
  if (snap.away.length > 0) return say(snap.away[0], snap.away[0], 'due')
  const due = new Set(snap.datasets.flatMap(d => d.cells.filter(c => c.state === 'due' || (!words.lists && c.state === 'never' && d.cadence !== 'on-demand')).map(c => c.id))).size
  if (due > 0) {
    return lastAt ? say(`${syncCountBlock(due, words.things)} to bring up to date`, `${syncCountBlock(due, words.things)} to update`, 'due')
      : say('Not synced yet', 'Not synced yet', 'due')
  }
  return lastAt ? say(`Your ${many} are up to date`, `Synced ${syncWhenBlock(lastAt)}`, 'good') : say('Nothing to sync yet', 'Nothing to sync yet', 'idle')
}

/** The sources that have nothing for a thing, when they are more than one: it is then said once, not under each. */
const lackingBlock = (snap: SyncSnapshotBlock, id: string) => {
  const lacking = snap.datasets.filter(d => d.nothing.ids.includes(id))
  return lacking.length > 1 ? lacking : null
}

/** "Nothing at 9 of 14 sources: ACME": things several sources have nothing for, those with the same sources together. */
export function syncNowhereBlock(snap: SyncSnapshotBlock, onRun: (datasets: string[], ids: string[]) => void): SyncNowhereBlock[] {
  const lines = new Map<string, { lacking: SyncDatasetViewBlock[]; of: number; ids: string[] }>()
  for (const id of new Set(snap.datasets.flatMap(d => d.nothing.ids))) {
    const lacking = lackingBlock(snap, id)
    if (!lacking) continue
    const of = lacking.length + snap.datasets.filter(d => d.cells.some(c => c.id === id)).length
    const key = `${lacking.map(d => d.id).join('|')}/${of}`
    const line = lines.get(key)
    if (line) line.ids.push(id)
    else lines.set(key, { lacking, of, ids: [id] })
  }
  return [...lines].sort(([, a], [, b]) => b.lacking.length - a.lacking.length).map(([key, { lacking, of, ids }]) => {
    const names = ids.map(id => snap.names[id] ?? id).join(', ')
    const ready = lacking.filter(d => d.available).map(d => d.id)
    return {
      key,
      text: `Nothing at ${lacking.length} of ${of} sources: ${names}`,
      sources: lacking.map(d => d.label),
      again: { label: 'Try again', title: `Ask these sources again for ${names}`, disabled: !snap.canSync || ready.length === 0, onClick: () => onRun(ready, ids) },
    }
  })
}

/** One kind of data: a mark for each of the person's things, or a bar for a list too long for marks. */
export function syncDatasetRowBlock(v: SyncDatasetViewBlock, snap: SyncSnapshotBlock, scope: SyncScopeBlock, words: SyncWordsBlock, onRun: (ids?: string[]) => void): SyncRowBlock {
  const name = (id: string) => snap.names[id] ?? id
  // With one list, everything is the person's: `everyone` is only the scope that takes jobs along
  const marks = !words.lists || scope === 'yours'
  const mine = Boolean(words.lists) && scope === 'yours'
  const tally = mine ? v.yours : v.everyone
  const failures = mine ? v.failures.filter(f => f.yours) : v.failures
  const waiting = mine ? v.waitingYours : v.waiting
  // On the person's own list, someone else's thing being fetched is not this row's business
  const fetching = v.working !== null && (!mine || v.cells.some(c => c.id === v.working))
  const busy = fetching || waiting > 0
  const nothing = v.nothing.ids.filter(id => !lackingBlock(snap, id))
  const list = !words.lists ? `your ${words.things[1]}` : words.lists[scope].toLowerCase()
  return {
    id: v.id,
    label: v.label,
    about: `${v.about ? `${v.about}. ` : ''}Runs ${syncCadenceWordsBlock(v.cadence, words.daily)}.`,
    status: fetching ? (v.working ? `Fetching ${name(v.working)}` : 'Running') : waiting > 0 ? `${waiting} waiting` : tally.lastAt ? syncWhenBlock(tally.lastAt) : 'Not yet',
    busy,
    spinning: fetching,
    failures: tally.failed > 0 ? failures.map(f => ({ key: f.id, label: f.id ? name(f.id) : 'Job', error: f.error, raw: f.raw })) : [],
    ...(marks ? { marks: v.cells.map(c => ({ key: c.id, title: name(c.id), state: c.state })) } : { share: tally }),
    run: {
      label: `Fetch ${v.label} now`,
      title: snap.canSync ? `Fetch ${v.label.toLowerCase()} now, for ${list}` : 'Fetching needs the desktop app',
      disabled: !snap.canSync || !v.available || busy,
      onClick: () => onRun(),
    },
    ...(marks && nothing.length > 0 ? {
      nothing: {
        text: `${v.nothing.words}: ${nothing.map(name).join(', ')}`,
        title: v.nothing.detail,
        again: { label: 'Try again', title: `Ask again whether ${v.label.toLowerCase()} has anything for ${nothing.map(name).join(', ')}`, disabled: !snap.canSync || !v.available, onClick: () => onRun(nothing) },
      },
    } : {}),
  }
}

/** What came in, newest first: one entry per thing, its kinds of data in the panel's order. */
export function syncRecentGroupsBlock(snap: SyncSnapshotBlock, onlyYours: boolean): SyncRecentGroupBlock[] {
  const order = new Map(snap.datasets.map((d, i) => [d.id, i]))
  const labelOf = (id: string) => snap.datasets.find(d => d.id === id)?.label ?? id
  const groups = new Map<string, { at: string; events: SyncSnapshotBlock['recent'] }>()
  for (const e of snap.recent) {
    if (onlyYours && !e.yours) continue
    // A job is about no thing: it is its own entry
    const key = e.id || `job:${e.dataset}`
    const group = groups.get(key) ?? { at: e.at, events: [] }
    // Newest first, so a later result for the same kind of data is already there
    if (!group.events.some(x => x.dataset === e.dataset)) group.events.push(e)
    groups.set(key, group)
  }
  const words = (e: SyncSnapshotBlock['recent'][number]) =>
    e.state === 'failed' ? e.detail ?? 'Failed'
      : e.state === 'retrying' ? `Will try again${e.detail ? `: ${e.detail}` : ''}`
        : e.detail ?? (e.state === 'not-covered' ? 'Not covered' : e.state === 'no-new' ? 'Nothing new' : 'Saved')
  return [...groups.entries()].slice(0, RECENT_SHOWN).map(([key, g]) => ({
    key,
    label: g.events[0].id ? snap.names[g.events[0].id] ?? g.events[0].id : labelOf(g.events[0].dataset),
    at: g.at,
    lines: [...g.events].sort((a, b) => (order.get(a.dataset) ?? 99) - (order.get(b.dataset) ?? 99)).map(e => ({
      key: e.dataset,
      label: labelOf(e.dataset),
      text: words(e),
      ...(e.state === 'failed' ? { tone: 'bad' as const } : e.state === 'retrying' ? { tone: 'warn' as const } : {}),
    })),
  }))
}
