import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineTabSyncOrch, type TabSyncDefinitionBlock } from '@/services/orchestrators/tabSyncOrch'
import { SyncAwayError, type SyncEngineDepsBlock } from '@/services/orchestrators/syncEngineOrch'
import { createSyncStoreBlock, type SyncShelfBlock } from '@/services/lego_blocks/integrations/syncStoreBlock'
import { createSyncSiteGateBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'
import { eachBackgroundSyncBlock, isBackgroundSyncOnBlock, setBackgroundSyncOnBlock, type BackgroundSyncBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'
import { syncCadenceWordsBlock, syncHeadlineBlock, syncRecentGroupsBlock, syncDatasetRowBlock } from '@/components/lego_blocks/units/syncEngineViewBlock'
import { untilBlock } from './helpers/untilBlock'

const settle = () => new Promise(r => setTimeout(r, 40))
type City = { id: string; title: string }

function rig(over: Partial<TabSyncDefinitionBlock<City>> = {}) {
  const files: Record<string, string> = {}
  const cities: City[] = [{ id: 'paris-1', title: 'Paris' }, { id: 'oslo-2', title: 'Oslo' }]
  const calls: string[] = []
  const shelf: SyncShelfBlock = { read: async (_r, n) => files[n] ?? null, write: async (_r, n, t) => { files[n] = t } }
  let at = Date.parse('2026-11-10T12:00:00Z')
  const deps: Partial<SyncEngineDepsBlock<never>> = {
    store: createSyncStoreBlock(shelf), root: async () => 'vault', gate: createSyncSiteGateBlock({ sleep: async () => {}, most: 3 }), online: () => true, now: () => new Date(at),
  }
  const sync = defineTabSyncOrch<City>({
    tab: 'weather',
    words: { things: ['city', 'cities'] },
    things: async () => [...cities],
    data: [
      { id: 'forecast', label: 'Forecast', about: 'Seven days.', site: 'a.com', every: { minutes: 60 }, anywhere: true, update: async (city) => { calls.push(city.title); return '7 days' } },
      { id: 'news', label: 'News', about: 'Headlines', site: 'b.com', every: 'daily', anywhere: true, job: true, update: async () => { calls.push('news') } },
    ],
    ...over,
  }, deps as never)
  return { sync, calls, files, cities, later: (minutes: number) => { at += minutes * 60_000 } }
}

describe('a sync declared by a tab', () => {
  it('fetches each thing and each job, keeps its records, and fetches nothing twice', async () => {
    const { sync, calls, files, later } = rig()
    await sync.syncDue()
    await untilBlock(() => {
      expect([...calls].sort()).toEqual(['Oslo', 'Paris', 'news'])
      expect(JSON.parse(files['forecast.json'])['paris-1']).toMatchObject({ outcome: 'fetched', detail: '7 days' })
    })
    later(30)
    await sync.syncDue()
    await settle()
    expect(calls).toHaveLength(3)
    later(31)
    await sync.syncDue()
    await untilBlock(() => expect(calls).toHaveLength(5))
  })

  it('the Sync button with everything fresh fetches everything again', async () => {
    const { sync, calls } = rig()
    await sync.syncNow()
    expect(calls).toHaveLength(3)
    await settle()
    await sync.syncNow()
    expect(calls).toHaveLength(6)
  })

  it('fetches what was added and nothing else, and does not start what was put off again', async () => {
    let asked = 0
    const { sync, cities } = rig({ data: [{ id: 'forecast', label: 'F', about: 'f', site: 'a.com', every: 'daily', anywhere: true, update: async () => { asked += 1; throw new SyncAwayError('Home is out of reach') } }] })
    await sync.syncDue()
    await untilBlock(() => expect(asked).toBe(1))
    await sync.changed()
    await settle()
    expect(asked).toBe(1)
    cities.push({ id: 'rome-3', title: 'Rome' })
    await sync.changed()
    await untilBlock(() => expect(asked).toBe(2))
  })

  it('says what is wrong with a declaration when it is written, not when it runs', () => {
    const one = { id: 'a', label: 'A', about: 'a', site: 's', every: 'daily' as const, update: async () => {} }
    expect(() => rig({ tab: 'My Tab' })).toThrow(/lowercase/)
    expect(() => rig({ data: [] })).toThrow(/at least one/)
    expect(() => rig({ data: [one, one] })).toThrow(/same id/)
    expect(() => rig({ data: [{ ...one, id: '../x' }] })).toThrow(/lowercase/)
    expect(() => rig({ data: [{ ...one, needs: ['b'] }] })).toThrow(/not there/)
    expect(() => rig({ data: [{ ...one, needs: ['b'] }, { ...one, id: 'b', needs: ['a'] }] })).toThrow(/needing itself/)
    expect(() => rig({ data: [{ ...one, every: { minutes: 0 } }] })).toThrow(/minute/)
    expect(() => rig({ things: undefined })).toThrow(/job: true/)
  })

  it('refuses two things with one id, and says so instead of mixing their records', async () => {
    const { sync, cities, calls } = rig()
    cities.push({ id: 'oslo-2', title: 'Other' })
    await sync.syncDue()
    await untilBlock(() => expect(syncHeadlineBlock(sync.read(), sync.words)).toMatchObject({ tone: 'bad', sub: expect.stringMatching(/same id/) }))
    expect(calls).toEqual([])
  })
})

describe('what the line and the sheet say', () => {
  it('follows a sync from never to up to date, a job included', async () => {
    const { sync } = rig()
    const words = sync.words
    const un = sync.subscribe(() => {})
    await untilBlock(() => expect(syncHeadlineBlock(sync.read(), words)).toMatchObject({ text: 'Not synced yet', tone: 'due' }))
    await sync.syncNow()
    // What a page sees is rebuilt at most a few times a second
    const snap = await untilBlock(() => {
      const now = sync.read()
      expect(syncHeadlineBlock(now, words)).toMatchObject({ text: 'Your cities are up to date', tone: 'good', busy: false, progress: null })
      return now
    })
    const rows = snap.datasets.map(d => syncDatasetRowBlock(d, snap, 'everyone', words, () => {}))
    expect(rows[0].marks?.map(m => m.title)).toEqual(['Oslo', 'Paris'])
    expect(rows[0].about).toBe('Seven days. Runs every hour.')
    const recent = syncRecentGroupsBlock(snap, false)
    expect(recent.map(g => g.label).sort()).toEqual(['News', 'Oslo', 'Paris'])
    un()
  })

  it('names what is out of reach without calling it a failure', async () => {
    const { sync } = rig({ data: [{ id: 'f', label: 'F', about: 'f', site: 'a.com', every: 'daily', anywhere: true, update: async () => { throw new SyncAwayError('The cluster needs the VPN') } }] })
    await sync.syncNow()
    await untilBlock(() => expect(syncHeadlineBlock(sync.read(), sync.words)).toMatchObject({ text: 'The cluster needs the VPN', tone: 'due' }))
  })

  it('with two lists speaks of the person\'s own first, and says the rest quietly', async () => {
    const words = { things: ['business', 'businesses'] as [string, string], lists: { yours: 'My businesses', everyone: 'Whole market' } }
    const all = [{ id: 'mine', title: 'Mine', yours: true }, { id: 'other', title: 'Other', yours: false }]
    const { sync } = rig({
      words,
      things: async () => all,
      data: [{ id: 'p', label: 'Prices', about: 'p', site: 'a.com', every: 'daily', anywhere: true, update: async (c) => { if (c.id === 'other') throw new Error('down') } }],
    })
    const un = sync.subscribe(() => {})
    await sync.syncNow('everyone')
    const [mine, everyone] = await untilBlock(() => {
      const snap = sync.read()
      expect(syncHeadlineBlock(snap, words)).toMatchObject({ text: 'Your businesses are up to date', tone: 'good' })
      const rows = (['yours', 'everyone'] as const).map(scope => syncDatasetRowBlock(snap.datasets[0], snap, scope, words, () => {}))
      expect(rows[1].share).toMatchObject({ total: 2, failed: 1 })
      return rows
    })
    expect([mine.marks?.length, mine.failures]).toEqual([1, []])
    expect([everyone.marks, everyone.share]).toMatchObject([undefined, { total: 2, failed: 1 }])
    expect(everyone.failures).toEqual([{ key: 'other', label: 'Other', error: 'down' }])
    un()
  })

  it('says how often in words', () => {
    expect([{ minutes: 15 }, { minutes: 60 }, { minutes: 180 }].map(c => syncCadenceWordsBlock(c))).toEqual(['every 15 minutes', 'every hour', 'every 3 hours'])
    expect(syncCadenceWordsBlock('daily', 'after each trading day')).toBe('after each trading day')
  })
})

describe('syncing while a tab is closed', () => {
  beforeEach(() => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } })
  })
  afterEach(() => { vi.unstubAllGlobals() })
  const sync = (id: string, work: () => Promise<unknown>): BackgroundSyncBlock => ({ id, label: id, syncDue: work, refresh: work })

  it('leaves out, unloaded, what is switched off, and goes on past what is broken', async () => {
    setBackgroundSyncOnBlock('off', false)
    expect([isBackgroundSyncOnBlock('off'), isBackgroundSyncOnBlock('on')]).toEqual([false, true])
    const ran: string[] = []
    const offLoad = vi.fn()
    const problems: string[] = []
    await eachBackgroundSyncBlock([
      { id: 'off', load: offLoad },
      { id: 'missing', load: async () => { throw new Error('no such file') } },
      { id: 'throws', load: async () => sync('throws', async () => { throw new Error('x') }) },
      { id: 'on', load: async () => sync('on', async () => { ran.push('on') }) },
    ], s => s.syncDue(), id => problems.push(id))
    expect(offLoad).not.toHaveBeenCalled()
    expect(problems).toEqual(['missing', 'throws'])
    expect(ran).toEqual(['on'])
    setBackgroundSyncOnBlock('off', true)
    expect(isBackgroundSyncOnBlock('off')).toBe(true)
  })
})
