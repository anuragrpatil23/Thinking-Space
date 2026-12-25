// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createSyncEngineOrch, SyncAwayError, SyncLaneStopBlock, SyncNeedsYouError, SyncNotCoveredError, SyncSourceError, type SyncDatasetBlock, type SyncEngineDepsBlock } from '@/services/orchestrators/syncEngineOrch'
import { createSyncSiteGateBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'
import { SyncRecordUnreadableBlock } from '@/services/lego_blocks/integrations/syncStoreBlock'
import type { SyncLedgerBlock, SyncResultBlock, SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import { untilBlock } from './helpers/untilBlock'

interface FactsBlock { type?: string }
type CompanyBlock = SyncThingBlock<FactsBlock>

/** A day that settles at 22:00 UTC on weekdays, the way a market's does. */
const dayStart = (now: Date): Date => {
  const at = new Date(now)
  at.setUTCHours(22, 0, 0, 0)
  while (at > now || at.getUTCDay() === 0 || at.getUTCDay() === 6) at.setUTCDate(at.getUTCDate() - 1)
  return at
}

// Tuesday 2026-11-10, 5:30 PM New York
const START = Date.parse('2026-11-10T22:30:00Z')

function rig(yours = ['AAPL', 'MSFT', 'NVDA']) {
  const vault: Record<string, SyncLedgerBlock> = {}
  const clock = { at: START }
  const pauses: number[] = []
  const deps: SyncEngineDepsBlock<CompanyBlock, FactsBlock> = {
    label: 'Test sync',
    dayStart,
    roster: async (_root, mine) => [...mine].sort().map(id => ({ id, yours: true })),
    now: () => new Date(clock.at),
    // A real turn of the event loop, so lanes interleave as they would
    gate: createSyncSiteGateBlock({ most: 3, sleep: (ms) => { pauses.push(ms); return new Promise(r => setTimeout(r, 0)) } }),
    root: async () => '/data',
    store: {
      readLedger: async (_root, id) => ({ ...vault[id] }),
      writeLedger: async (_root, id, ledger) => (vault[id] = { ...ledger }),
      startAgain: async (_root, id) => (vault[id] = {}),
      readFacts: async () => ({}),
      writeFacts: async () => undefined,
    },
    readYours: async () => yours,
    writeYours: async () => undefined,
    tracked: async () => [],
  }
  const engine = createSyncEngineOrch(deps)
  /** Sync now for yours, and wait for the run to close (the ledgers are written then). */
  const run = async () => {
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    const states = await engine.syncNow('yours')
    await closed
    return states
  }
  return { vault, clock, pauses, deps, engine, run }
}

/** A dataset whose sync is scripted per ticker and which records what ran together. */
function dataset(id: string, lane: string, over: Partial<SyncDatasetBlock<CompanyBlock, FactsBlock>> = {}, script: (ticker: string, nth: number) => SyncResultBlock<FactsBlock> | Error = () => ({ outcome: 'fetched' })) {
  const calls: string[] = []
  const seen = new Map<string, number>()
  const d: SyncDatasetBlock<CompanyBlock, FactsBlock> = {
    id, label: id, about: '', lane, cadence: 'daily', order: 10, covers: () => true, available: () => true,
    sync: async (company) => {
      const ticker = company?.id ?? ''
      const nth = (seen.get(ticker) ?? 0) + 1
      seen.set(ticker, nth)
      calls.push(ticker)
      trace.push(`+${id}|${ticker}`)
      await new Promise(r => setTimeout(r, 1))
      trace.push(`-${id}|${ticker}`)
      const result = script(ticker, nth)
      if (result instanceof Error) throw result
      return result
    },
    ...over,
  }
  return { d, calls }
}
let trace: string[] = []

/** The most items of `match` open at once in the trace. */
function mostAtOnce(match: (key: string) => boolean): number {
  let open = 0
  let most = 0
  for (const step of trace) {
    if (!match(step.slice(1))) continue
    open += step[0] === '+' ? 1 : -1
    most = Math.max(most, open)
  }
  return most
}

describe('the sync engine', () => {
  it('runs one item per site and one per company at a time, with sites side by side', async () => {
    trace = []
    const { engine } = rig()
    engine.registerDataset(dataset('prices', 'yahoo').d)
    engine.registerDataset(dataset('options', 'yahoo', { order: 20 }).d)
    engine.registerDataset(dataset('calls', 'stockanalysis', { order: 30 }).d)
    const states = await engine.syncNow('yours')
    expect(Object.keys(states)).toHaveLength(9)
    expect(mostAtOnce(k => !k.startsWith('calls'))).toBe(1)
    for (const ticker of ['AAPL', 'MSFT', 'NVDA']) expect(mostAtOnce(k => k.endsWith(`|${ticker}`))).toBe(1)
    expect(mostAtOnce(() => true)).toBe(2)
  })

  it('waits for what a dataset needs, and puts it off when that failed', async () => {
    trace = []
    const { engine, vault, run } = rig()
    engine.registerDataset(dataset('prices', 'yahoo', {}, t => (t === 'MSFT' ? new Error('HTTP 500') : { outcome: 'fetched' })).d)
    const options = dataset('options', 'other', { order: 20, needs: ['prices'] })
    engine.registerDataset(options.d)
    const states = await run()
    for (const ticker of ['AAPL', 'NVDA']) expect(trace.indexOf(`-prices|${ticker}`)).toBeLessThan(trace.indexOf(`+options|${ticker}`))
    expect(states).toMatchObject({ 'prices|MSFT': 'failed', 'options|MSFT': 'postponed', 'options|AAPL': 'fetched' })
    expect(options.calls).not.toContain('MSFT')
    // Put off is not a failure: nothing is written, so it stays due
    expect(vault.options.MSFT).toBeUndefined()
    expect(vault.prices.MSFT).toMatchObject({ error: 'HTTP 500', fails: 1 })
  })

  it('tries a failure once more at the end of the run before writing it down', async () => {
    trace = []
    const { engine, vault, run } = rig()
    const flaky = dataset('prices', 'yahoo', {}, (t, nth) => (t === 'AAPL' && nth === 1 ? new Error('socket hang up') : { outcome: 'fetched' }))
    engine.registerDataset(flaky.d)
    const states = await run()
    expect(flaky.calls).toEqual(['AAPL', 'MSFT', 'NVDA', 'AAPL'])
    expect(states['prices|AAPL']).toBe('fetched')
    expect(vault.prices.AAPL.failedAt).toBeUndefined()
    expect(engine.read().recent.some(e => e.state === 'retrying' && e.id === 'AAPL')).toBe(true)
  })

  it('gives a site that is limiting requests room, then leaves its lane for the next check', async () => {
    trace = []
    const { engine, pauses } = rig(['A', 'B', 'C', 'D', 'E'])
    const limited = dataset('prices', 'yahoo', {}, () => new Error('HTTP 429'))
    const other = dataset('calls', 'stockanalysis', { order: 30 })
    engine.registerDataset(limited.d)
    engine.registerDataset(other.d)
    const states = await engine.syncNow('yours')
    expect(limited.calls).toHaveLength(3)
    expect(pauses).toContain(20_000)
    expect(pauses).toContain(40_000)
    expect(Object.values(states).filter(s => s === 'postponed').length).toBeGreaterThan(0)
    expect(other.calls).toHaveLength(5)
    expect(engine.read().notices[0]).toMatch(/limiting requests/)
  })

  it('stops a lane at once when a dataset says every item would fail the same way', async () => {
    trace = []
    const { engine, vault, run } = rig()
    const library = dataset('value-line', 'library', {}, () => new SyncLaneStopBlock('The library login did not work'))
    engine.registerDataset(library.d)
    await run()
    expect(library.calls).toEqual(['AAPL'])
    expect(Object.keys(vault['value-line'])).toEqual(['AAPL'])
    expect(engine.read().notices).toEqual(['The library login did not work'])
  })

  it('syncs only what is due on its own, at most every ten minutes, and a second device finds nothing to do', async () => {
    trace = []
    const first = rig()
    const prices = dataset('prices', 'yahoo')
    const quotes = dataset('live-quote', 'yahoo', { cadence: 'on-demand', order: 5 })
    first.engine.registerDataset(prices.d)
    first.engine.registerDataset(quotes.d)
    const drained = new Promise<void>(r => first.engine.onDrained(() => r()))
    await first.engine.syncDue()
    await drained
    expect(prices.calls).toEqual(['AAPL', 'MSFT', 'NVDA'])
    expect(quotes.calls).toEqual([])
    await first.engine.syncDue()
    expect(prices.calls).toHaveLength(3)

    // Another device, same vault
    const second = rig()
    Object.assign(second.vault, first.vault)
    const again = dataset('prices', 'yahoo')
    second.engine.registerDataset(again.d)
    await second.engine.syncDue()
    await untilBlock(() => expect(second.engine.read().datasets[0].yours).toMatchObject({ total: 3, fresh: 3, due: 0 }))
    expect(again.calls).toEqual([])
  })

  it('Stop ends the run after the item in hand; what was waiting stays due', async () => {
    trace = []
    const { engine, vault } = rig()
    const prices = dataset('prices', 'yahoo')
    engine.registerDataset(prices.d)
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    const done = engine.syncNow('yours')
    await new Promise(r => setTimeout(r, 0))
    engine.stop()
    const states = await done
    await closed
    expect(prices.calls).toEqual(['AAPL'])
    expect(states).toMatchObject({ 'prices|MSFT': 'postponed', 'prices|NVDA': 'postponed' })
    expect(Object.keys(vault.prices)).toEqual(['AAPL'])
    expect(engine.read().run).toBeNull()
  })

  it('records "nothing there" as not covered, learns what a company is, and waits for you on a sign-in', async () => {
    trace = []
    const { engine, vault, run } = rig(['AAPL', 'TQQQ'])
    engine.registerDataset(dataset('prices', 'yahoo', {}, t => ({ outcome: 'fetched', facts: { type: t === 'TQQQ' ? 'fund' : 'stock' } })).d)
    const estimates = dataset('estimates', 'other', { order: 20, needs: ['prices'], covers: c => c.facts?.type !== 'fund' }, () => new SyncNotCoveredError('No analyst revenue estimates'))
    engine.registerDataset(estimates.d)
    const account = dataset('account', 'bank', { order: 1, job: true, covers: () => false }, () => new SyncNeedsYouError('Sign in again'))
    engine.registerDataset(account.d)
    await engine.syncNow('everyone')
    await run()
    // The fund is learned to be one before estimates plan for it: never asked
    expect(estimates.calls).toEqual(['AAPL'])
    expect(vault.estimates.AAPL).toMatchObject({ outcome: 'not-covered', detail: 'No analyst revenue estimates' })
    expect(vault.estimates.AAPL.failedAt).toBeUndefined()
    expect(vault.account['']).toMatchObject({ waitsForYou: true })
    // Not tried again on its own
    await engine.syncDue()
    expect(account.calls).toHaveLength(1)
  })

  it('a source that has nothing for a thing: no mark, named once, and asked again only by its name', async () => {
    trace = []
    const { engine, run } = rig(['AAPL', 'MSFT'])
    const news = dataset('news', 'site', { nothingWords: 'Not at the site' }, (t, nth) =>
      t === 'MSFT' && nth === 1 ? new SyncNotCoveredError('Only stocks traded in the US', 'when-asked') : { outcome: 'fetched' })
    engine.registerDataset(news.d)
    await run()
    const view = () => engine.read().datasets.find(d => d.id === 'news')!
    await untilBlock(() => view().nothing.ids.length === 1)
    expect(view().nothing).toEqual({ words: 'Not at the site', ids: ['MSFT'], detail: 'Only stocks traded in the US' })
    expect(view().cells.map(c => c.id)).toEqual(['AAPL'])
    await engine.sync({ scope: 'yours', mode: 'force', datasets: ['news'] })
    expect(news.calls).toEqual(['AAPL', 'MSFT', 'AAPL'])
    await engine.sync({ scope: 'yours', mode: 'force', datasets: ['news'], ids: ['MSFT'] })
    expect(news.calls).toEqual(['AAPL', 'MSFT', 'AAPL', 'MSFT'])
    await untilBlock(() => view().cells.length === 2)
    expect(view().nothing.ids).toEqual([])
  })

  it('keeps what a source sent beside the plain line of a failure', async () => {
    trace = []
    const { engine, vault, run } = rig(['AAPL'])
    engine.registerDataset(dataset('news', 'site', {}, () => new SyncSourceError('The site answered: an error', '{"status":500}')).d)
    await run()
    expect(vault.news.AAPL).toMatchObject({ error: 'The site answered: an error', raw: '{"status":500}' })
    expect(engine.read().datasets[0].failures[0]).toMatchObject({ error: 'The site answered: an error', raw: '{"status":500}' })
  })

  it('lets a dataset write what it batched once, after its last item', async () => {
    trace = []
    const { engine } = rig()
    let flushed = 0
    engine.registerDataset(dataset('live-quote', 'yahoo', { cadence: 'on-demand', flush: async () => { flushed += 1 } }).d)
    await engine.syncNow('yours')
    expect(flushed).toBe(1)
  })

  it('says so when what a dataset batched could not be written, and leaves its site for the next check', async () => {
    trace = []
    const { engine, run } = rig()
    let isFull = true
    engine.registerDataset(dataset('live-quote', 'yahoo', { label: 'Live quotes', cadence: 'on-demand', order: 5, flush: async () => { if (isFull) throw new Error('No space left on the disk') } }).d)
    const later = dataset('options', 'yahoo', { order: 20 })
    engine.registerDataset(later.d)
    await run()
    expect(engine.read().notices).toEqual(['Live quotes: what was fetched could not be saved. No space left on the disk'])
    expect(later.calls).toEqual([])
    isFull = false
    await run()
    expect(engine.read().notices).toEqual([])
    expect(later.calls).toHaveLength(3)
  })

  it('asks again for what was fetched and could not be written, on its own, and records it once it is', async () => {
    const { engine, vault, run, clock } = rig()
    let isFull = false
    const quotes = dataset('quotes', 'yahoo', { flush: async () => { if (isFull) throw new Error('No space left on the disk') } })
    engine.registerDataset(quotes.d)
    await run()
    const before = structuredClone(vault.quotes)
    expect(Object.keys(before)).toHaveLength(3)

    clock.at += 24 * 60 * 60 * 1000
    isFull = true
    await run()
    expect(vault.quotes).toEqual(before)
    expect(engine.read().datasets[0].cells.map(c => c.state)).toEqual(['due', 'due', 'due'])

    isFull = false
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    await engine.syncAuto({ scope: 'yours', mode: 'due' })
    await closed
    expect(quotes.calls).toHaveLength(9)
    expect(engine.read().datasets[0].cells.map(c => c.state)).toEqual(['fresh', 'fresh', 'fresh'])
    expect(Date.parse(vault.quotes.AAPL.okAt!)).toBe(clock.at)
  })

  it('a quit after the ledgers were saved and before the batch was written: the next start asks again', async () => {
    const { engine, vault, clock, deps } = rig()
    let isFlushing = false
    const quotes = dataset('quotes', 'yahoo', { flush: () => { isFlushing = true; return new Promise(() => {}) } })
    engine.registerDataset(quotes.d)
    // Another site's work ends meanwhile, and every ledger that has news is saved
    engine.registerDataset(dataset('news', 'b', {
      job: true,
      sync: async () => {
        await untilBlock(() => expect(isFlushing).toBe(true))
        clock.at += 30_000
        return { outcome: 'fetched' }
      },
    }).d)
    void engine.syncNow('everyone')
    await untilBlock(() => expect(Object.keys(vault.news ?? {})).toHaveLength(1))
    expect(quotes.calls).toHaveLength(3)
    expect(vault.quotes ?? {}).toEqual({})

    const next = createSyncEngineOrch({ ...deps, gate: createSyncSiteGateBlock({ most: 3, sleep: async () => undefined }) })
    const again = dataset('quotes', 'yahoo', { flush: async () => undefined })
    next.registerDataset(again.d)
    const closed = new Promise<void>(r => next.onDrained(() => r()))
    await next.syncAuto({ scope: 'yours', mode: 'due' })
    await closed
    expect(again.calls).toHaveLength(3)
    expect(Object.keys(vault.quotes)).toHaveLength(3)
  })

  it('writes the batch during a long run too, so a quit costs little of it', async () => {
    const { engine, vault, clock } = rig(['A', 'B', 'C', 'D'])
    const saved: number[] = []
    let n = 0
    engine.registerDataset(dataset('filings', 'sec', {
      flush: async () => { saved.push(n) },
      sync: async () => {
        saved.push(-Object.keys(vault.filings ?? {}).length)
        n += 1
        clock.at += 15_000
        return { outcome: 'fetched' }
      },
    }).d)
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    await engine.syncNow('yours')
    await closed
    // Before each item, how many the vault has (as a minus); after a flush, how many were fetched
    expect(saved).toEqual([-0, -0, -0, 3, -3, 4])
    expect(Object.keys(vault.filings)).toHaveLength(4)
  })

  it('writes the batch at the end when another dataset stopped the site before its last item', async () => {
    const { engine, vault, run } = rig()
    let flushed = 0
    const quotes = dataset('quotes', 'sec', { order: 20, flush: async () => { flushed += 1 } })
    engine.registerDataset(quotes.d)
    // Next in line once AAPL's quote is in
    engine.registerDataset(dataset('stopper', 'sec', { order: 5, needs: ['quotes'], covers: c => c.id === 'AAPL' }, () => new SyncLaneStopBlock('No more today')).d)
    await run()
    expect(quotes.calls).toEqual(['AAPL'])
    expect(flushed).toBe(1)
    expect(Object.keys(vault.quotes)).toEqual(['AAPL'])
  })
})

describe('what must never be mistaken for something else', () => {
  it('does not fetch a dataset whose record cannot be read, says so, and starts it again only by hand', async () => {
    const { engine, deps, vault, run } = rig(['AAPL'])
    const read = deps.store.readLedger
    let damaged = true
    deps.store.readLedger = async (root, id) => {
      if (id === 'prices' && damaged) throw new SyncRecordUnreadableBlock('prices.json is damaged')
      return read(root, id)
    }
    deps.store.startAgain = async (_root, id) => { damaged = false; return (vault[id] = {}) }
    const prices = dataset('prices', 'a'), news = dataset('news', 'b')
    engine.registerDataset(prices.d)
    engine.registerDataset(news.d)
    await run()
    expect([prices.calls, news.calls]).toEqual([[], ['AAPL']])
    expect(engine.read().notices.join()).toMatch(/prices: its record cannot be read/)
    expect(vault.prices).toBeUndefined()
    await engine.sync({ scope: 'yours', mode: 'force', datasets: ['prices'] })
    expect(prices.calls).toEqual(['AAPL'])
    expect(engine.read().notices).toEqual([])
  })

  it('plans nothing, not even a job, when the list of things cannot be read; and says why', async () => {
    const { engine, deps } = rig()
    deps.readYours = async () => { throw new Error('yours.json is damaged') }
    const job = dataset('job', 'a', { job: true, mine: true })
    engine.registerDataset(job.d)
    expect(await engine.syncNow('everyone')).toEqual({})
    expect(job.calls).toEqual([])
    expect(engine.read().problem).toBe('yours.json is damaged')
  })

  it('records nothing for a source out of reach, leaves the rest of it alone, and tries at the next check', async () => {
    const { engine, vault, run } = rig()
    let near = false
    const { d, calls } = dataset('cluster', 'home', {}, () => (near ? { outcome: 'fetched' } : new SyncAwayError('The cluster needs the VPN')))
    engine.registerDataset(d)
    await run()
    expect(calls).toHaveLength(1)
    expect(vault.cluster ?? {}).toEqual({})
    expect(engine.read().away).toEqual(['The cluster needs the VPN'])
    expect(engine.read().datasets[0].yours).toMatchObject({ failed: 0, due: 3 })
    near = true
    await run()
    expect(Object.keys(vault.cluster)).toHaveLength(3)
    expect(engine.read().away).toEqual([])
  })

  it('asks for the rest first at the next check, so one address that never answers does not hold them up for good', async () => {
    const { engine, vault, run } = rig()
    const { d, calls } = dataset('pages', 'site', {}, t => (t === 'AAPL' ? new SyncAwayError('It did not answer') : { outcome: 'fetched' }))
    engine.registerDataset(d)
    await run()
    expect(calls).toEqual(['AAPL'])
    await run()
    expect(calls).toEqual(['AAPL', 'MSFT', 'NVDA', 'AAPL'])
    expect(Object.keys(vault.pages).sort()).toEqual(['MSFT', 'NVDA'])
  })

  it('does not write down a fetch you stopped as one that failed', async () => {
    const { engine, vault } = rig(['AAPL'])
    const { d } = dataset('slow', 'a')
    let begun = false
    d.sync = (_c, { signal }) => new Promise((_r, reject) => { begun = true; signal.addEventListener('abort', () => reject(new Error('aborted'))) })
    engine.registerDataset(d)
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    const asked = engine.syncNow('yours')
    await untilBlock(() => expect(begun).toBe(true))
    engine.stop()
    expect(await asked).toEqual({ 'slow|AAPL': 'postponed' })
    await closed
    expect(vault.slow ?? {}).toEqual({})
  })

  it('ends a fetch that never ends, so its site is free again', async () => {
    const { engine, vault, run } = rig(['AAPL', 'MSFT'])
    let ended = 0
    const { d } = dataset('stuck', 'a', { limitMs: 5 })
    d.sync = (c, { signal }) => (c?.id === 'MSFT' ? Promise.resolve({ outcome: 'fetched' }) : new Promise(() => { signal.addEventListener('abort', () => { ended += 1 }) }))
    engine.registerDataset(d)
    expect(await run()).toEqual({ 'stuck|AAPL': 'failed', 'stuck|MSFT': 'fetched' })
    expect(ended).toBe(2)
    expect(vault.stuck.AAPL.error).toMatch(/too long/)
  })

  it('without a network waits, and does not use up the check', async () => {
    const { engine, deps } = rig(['AAPL'])
    let online = false
    deps.online = () => online
    const { d, calls } = dataset('prices', 'a')
    engine.registerDataset(d)
    await engine.syncDue()
    expect(calls).toEqual([])
    online = true
    const closed = new Promise<void>(r => engine.onDrained(() => r()))
    await engine.syncDue()
    await closed
    expect(calls).toEqual(['AAPL'])
  })

  it('never carries one vault\'s records into another', async () => {
    const { engine, deps, run } = rig(['AAPL'])
    const vaults: Record<string, Record<string, SyncLedgerBlock>> = { one: {}, two: {} }
    let root = 'one', failing = true
    deps.root = async () => root
    deps.store.readLedger = async (r, id) => ({ ...vaults[r][id] })
    deps.store.writeLedger = async (r, id, l) => { if (failing) throw new Error('disk full'); return (vaults[r][id] = { ...l }) }
    const { d, calls } = dataset('prices', 'a')
    engine.registerDataset(d)
    await run()
    root = 'two'; failing = false
    // The run the change starts is not awaited by changed(): wait for it to end, not for a time.
    const ended = new Promise<void>(resolve => { const stop = engine.onDrained(() => { stop(); resolve() }) })
    await engine.changed()
    await ended
    expect(calls).toEqual(['AAPL', 'AAPL'])
    expect(vaults.one).toEqual({})
    expect(Object.keys(vaults.two.prices)).toEqual(['AAPL'])
  })
})

describe('more than one tab', () => {
  it('two engines never ask one site together, and a person waits for one item, not a whole run', async () => {
    const a = rig(['A1', 'A2', 'A3', 'A4']), b = rig(['B1'])
    b.deps.gate = a.deps.gate
    // The gate is read when the engine is made
    const other = createSyncEngineOrch(b.deps)
    a.engine.registerDataset(dataset('one', 'https://www.site.com').d)
    other.registerDataset(dataset('two', 'site.com').d)
    trace = []
    const long = a.engine.syncAuto({ scope: 'everyone', mode: 'due' })
    await new Promise(r => setTimeout(r, 0))
    await other.syncNow('yours')
    expect(trace.filter(t => t.startsWith('+')).indexOf('+two|B1')).toBeLessThanOrEqual(2)
    await long
    expect(mostAtOnce(() => true)).toBe(1)
  })

  it('takes everything as the person\'s own when there is one list, and takes in a thing added during a run', async () => {
    const { deps } = rig()
    const ids = ['x']
    const engine = createSyncEngineOrch({ ...deps, readYours: undefined, writeYours: undefined, tracked: undefined, roster: async () => ids.map(id => ({ id, label: id.toUpperCase() })) })
    const { d, calls } = dataset('info', 'a')
    engine.registerDataset(d)
    const run = engine.syncNow('everyone')
    ids.push('y')
    await new Promise(r => setTimeout(r, 0))
    await engine.changed()
    await run
    await untilBlock(() => {
      expect(calls).toEqual(['x', 'y'])
      expect(engine.read()).toMatchObject({ things: { yours: 2, everyone: 2 }, names: { x: 'X', y: 'Y' } })
    })
  })
})
