import { describe, expect, it } from 'vitest'
import {
  entryDueBlock,
  planBlock,
  recordFailureBlock,
  recordResultBlock,
  tallyBlock,
  cadenceDueBlock,
  localDayStartBlock,
  type SyncDatasetPlanBlock,
  type SyncThingBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'

/** A day that settles at 22:00 UTC on weekdays, the way a market's does. */
const dayStart = (now: Date): Date => {
  const at = new Date(now)
  at.setUTCHours(22, 0, 0, 0)
  while (at > now || at.getUTCDay() === 0 || at.getUTCDay() === 6) at.setUTCDate(at.getUTCDate() - 1)
  return at
}

// Tuesday 2026-11-10, 5:30 PM New York: the day has settled (22:00 UTC)
const now = new Date('2026-11-10T22:30:00Z')
const co = (id: string, yours: boolean, uncounted = false): SyncThingBlock => ({ id, yours, uncounted })
const companies = [co('ZM', false), co('NVDA', true), co('AAPL', true), co('SPY', true, true)]
const prices: SyncDatasetPlanBlock = { id: 'prices', cadence: 'daily', order: 10, covers: () => true }
const quotes: SyncDatasetPlanBlock = { id: 'live-quote', cadence: 'on-demand', order: 5, covers: c => c.yours === true }
const calls: SyncDatasetPlanBlock = { id: 'calls', cadence: 'daily', order: 60, covers: c => c.yours === true && !c.uncounted }
const job: SyncDatasetPlanBlock = { id: 'back-issues', cadence: 'daily', order: 95, job: true, covers: () => false }

describe('when an item is due', () => {
  it('never synced is due; synced since the day settled is not', () => {
    expect(entryDueBlock(undefined, 'daily', now, dayStart)).toBe(true)
    expect(entryDueBlock(recordResultBlock({ outcome: 'no-new' }, '2026-11-10T22:10:00Z'), 'daily', now, dayStart)).toBe(false)
    expect(entryDueBlock(recordResultBlock({ outcome: 'fetched' }, '2026-11-10T15:00:00Z'), 'daily', now, dayStart)).toBe(true)
  })
  it('a failure is tried again after half an hour, three times, then once per trading day', () => {
    const once = recordFailureBlock(recordResultBlock({ outcome: 'fetched' }, '2026-11-09T23:00:00Z'), 'HTTP 500', '2026-11-10T22:10:00Z')
    expect(once).toMatchObject({ okAt: '2026-11-09T23:00:00Z', fails: 1, error: 'HTTP 500' })
    expect(entryDueBlock(once, 'daily', now, dayStart)).toBe(false)
    expect(entryDueBlock(once, 'daily', new Date('2026-11-10T22:41:00Z'), dayStart)).toBe(true)
    const thrice = recordFailureBlock(recordFailureBlock(once, 'x', '2026-11-10T22:45:00Z'), 'x', '2026-11-10T23:20:00Z')
    expect(thrice.fails).toBe(3)
    expect(entryDueBlock(thrice, 'daily', new Date('2026-11-11T15:00:00Z'), dayStart)).toBe(false)
    expect(entryDueBlock(thrice, 'daily', new Date('2026-11-11T22:05:00Z'), dayStart)).toBe(true)
  })
  it('a sync that works clears the failure count', () => {
    const failed = recordFailureBlock(undefined, 'x', '2026-11-10T20:00:00Z')
    const again = recordFailureBlock(recordResultBlock({ outcome: 'fetched' }, '2026-11-10T21:00:00Z'), 'y', '2026-11-10T22:00:00Z')
    expect(failed.fails).toBe(1)
    expect(again.fails).toBe(1)
  })
  it('a company the source does not cover is asked again after a month', () => {
    const entry = recordResultBlock({ outcome: 'not-covered' }, '2026-10-20T00:00:00Z')
    expect(entryDueBlock(entry, 'daily', now, dayStart)).toBe(false)
    expect(entryDueBlock(entry, 'daily', new Date('2026-11-25T00:00:00Z'), dayStart)).toBe(true)
  })
  it('or after the days the dataset said, or never on its own', () => {
    const days = recordResultBlock({ outcome: 'not-covered', again: 1 }, '2026-11-09T12:00:00Z')
    expect(entryDueBlock(days, 'monthly', now, dayStart)).toBe(true)
    const asked = recordResultBlock({ outcome: 'not-covered', again: 'when-asked' }, '2020-01-01T00:00:00Z')
    expect(entryDueBlock(asked, 'daily', now, dayStart)).toBe(false)
    // Found after all: nothing of it stays
    expect(recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:10:00Z')).not.toHaveProperty('again')
  })
})

describe('what a request asks for', () => {
  const fresh = recordResultBlock({ outcome: 'no-new' }, '2026-11-10T22:10:00Z')
  const ledgers = { prices: { NVDA: fresh, ZM: fresh }, calls: { AAPL: recordFailureBlock(undefined, 'x', '2026-11-10T22:20:00Z') } }
  const keys = (ask: Parameters<typeof planBlock>[3]) => planBlock([prices, quotes, calls, job], companies, ledgers, ask, now, dayStart).map(i => i.key)

  it('the automatic check: only what is due, yours first, in dataset order', () => {
    expect(keys({ scope: 'everyone', mode: 'due' })).toEqual(['prices|AAPL', 'prices|SPY', 'calls|NVDA', 'back-issues|'])
  })
  it('Sync now for yours: what is due, what failed, and everything on demand; no one else, no job', () => {
    expect(keys({ scope: 'yours', mode: 'now' })).toEqual([
      'live-quote|AAPL', 'live-quote|NVDA', 'live-quote|SPY', 'prices|AAPL', 'prices|SPY', 'calls|AAPL', 'calls|NVDA',
    ])
  })
  it('your own account (a mine job): Sync mine always pulls it, the automatic check only when due', () => {
    const account: SyncDatasetPlanBlock = { id: 'bank-account', cadence: 'six-hours', order: 1, job: true, mine: true, covers: () => false }
    const fresh = { 'bank-account': { '': recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:00:00Z') } }
    const plan = (ask: Parameters<typeof planBlock>[3]) => planBlock([account, prices], companies, fresh, ask, now, dayStart)
    expect(plan({ scope: 'yours', mode: 'now' })[0]).toMatchObject({ key: 'bank-account|', yours: true })
    expect(plan({ scope: 'everyone', mode: 'due' }).map(i => i.key)).not.toContain('bank-account|')
  })
  it('a dataset forced: every company it covers, due or not', () => {
    expect(keys({ scope: 'everyone', mode: 'force', datasets: ['prices'] })).toEqual(['prices|AAPL', 'prices|NVDA', 'prices|SPY', 'prices|ZM'])
    expect(keys({ scope: 'yours', mode: 'force', datasets: ['back-issues'] })).toEqual(['back-issues|'])
  })
  it('what waits to be asked for is asked only by its own name, not with a whole list', () => {
    const none = { prices: { NVDA: recordResultBlock({ outcome: 'not-covered', again: 'when-asked' }, '2026-11-01T00:00:00Z') } }
    const plan = (ask: Parameters<typeof planBlock>[3]) => planBlock([prices], companies, none, ask, now, dayStart).map(i => i.key)
    expect(plan({ scope: 'yours', mode: 'due' })).not.toContain('prices|NVDA')
    expect(plan({ scope: 'yours', mode: 'now' })).not.toContain('prices|NVDA')
    expect(plan({ scope: 'yours', mode: 'force', datasets: ['prices'] })).not.toContain('prices|NVDA')
    expect(plan({ scope: 'yours', mode: 'force', datasets: ['prices'], ids: ['NVDA'] })).toEqual(['prices|NVDA'])
  })
  it('one company', () => {
    expect(keys({ scope: 'yours', mode: 'force', ids: ['NVDA'] })).toEqual(['live-quote|NVDA', 'prices|NVDA', 'calls|NVDA'])
  })
})

describe('where a dataset stands', () => {
  it('does not count a company its source has nothing for', () => {
    const ledger = { NVDA: recordResultBlock({ outcome: 'not-covered', again: 'when-asked' }, '2026-11-01T00:00:00Z'), AAPL: recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:10:00Z') }
    expect(tallyBlock(prices, companies.filter(c => ['NVDA', 'AAPL'].includes(c.id)), ledger, now, dayStart)).toMatchObject({ fresh: 1, due: 0, failed: 0 })
  })
  it('counts fresh, due and failed, and the newest sync that worked', () => {
    const ledger = {
      NVDA: recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:10:00Z'),
      AAPL: recordFailureBlock(recordResultBlock({ outcome: 'fetched' }, '2026-11-09T23:00:00Z'), 'x', '2026-11-10T22:20:00Z'),
    }
    expect(tallyBlock(prices, companies, ledger, now, dayStart)).toEqual({ total: 4, fresh: 1, due: 2, failed: 1, lastAt: '2026-11-10T22:10:00Z' })
  })
})

describe('a dataset that changes what it writes', () => {
  it('makes every company synced under an older version due, whatever its cadence', () => {
    const weekly: SyncDatasetPlanBlock = { id: 'sec', cadence: 'weekly', order: 40, covers: () => true, version: 5 }
    const old = recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:10:00Z', 4)
    const current = recordResultBlock({ outcome: 'fetched' }, '2026-11-10T22:10:00Z', 5)
    expect(entryDueBlock(old, 'weekly', now, dayStart, 5)).toBe(true)
    expect(entryDueBlock(current, 'weekly', now, dayStart, 5)).toBe(false)
    expect(planBlock([weekly], [co('AAPL', true), co('MSFT', true)], { sec: { AAPL: old, MSFT: current } }, { scope: 'yours', mode: 'due' }, now, dayStart).map(i => i.id)).toEqual(['AAPL'])
  })
})

describe('when a kind of data is due again', () => {
  const at = (iso: string) => Date.parse(iso)
  it('daily follows the day it is given, not a rolling clock, and does nothing twice over a weekend', () => {
    expect(cadenceDueBlock('daily', at('2026-11-10T21:59:00Z'), now, dayStart)).toBe(true)
    expect(cadenceDueBlock('daily', at('2026-11-10T22:05:00Z'), now, dayStart)).toBe(false)
    expect(cadenceDueBlock('daily', at('2026-11-13T23:00:00Z'), new Date('2026-11-15T18:00:00Z'), dayStart)).toBe(false)
  })
  it('daily by the person\'s own midnight', () => {
    const noon = new Date(2026, 10, 10, 12)
    expect(cadenceDueBlock('daily', new Date(2026, 10, 9, 23, 59).getTime(), noon, localDayStartBlock)).toBe(true)
    expect(cadenceDueBlock('daily', new Date(2026, 10, 10, 0, 1).getTime(), noon, localDayStartBlock)).toBe(false)
  })
  it('weekly and monthly go by the last sync; on demand never comes due', () => {
    expect(cadenceDueBlock('weekly', at('2026-11-04T22:30:00Z'), now, dayStart)).toBe(false)
    expect(cadenceDueBlock('weekly', at('2026-11-03T22:00:00Z'), now, dayStart)).toBe(true)
    expect(cadenceDueBlock('monthly', at('2026-10-20T00:00:00Z'), now, dayStart)).toBe(false)
    expect(cadenceDueBlock('monthly', at('2026-10-01T00:00:00Z'), now, dayStart)).toBe(true)
    expect(cadenceDueBlock('on-demand', 0, now, dayStart)).toBe(false)
  })
})
