import { afterEach, beforeEach, expect, it } from 'vitest'
import { getNextScheduledTaskRunAtBlock, getPreviousScheduledTaskRunAtBlock, type ScheduledTaskBlock } from '@/services/lego_blocks/integrations/schedulerSettingsBlock'

const midnight: ScheduledTaskBlock = { id: 'sync', action: 'vault_sync', enabled: true, timesOfDay: ['00:00'] }
const zone = process.env.TZ

beforeEach(() => { process.env.TZ = 'America/Chicago' })
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

it('in the first hour of the day the clocks go back, the next run is tomorrow and not the one that was', () => {
  const now = new Date(2026, 10, 1, 0, 30).getTime()
  expect(getNextScheduledTaskRunAtBlock(midnight, now)).toBe(new Date(2026, 10, 2).getTime())
})

it('in the first hour after the day the clocks went forward, the last run was yesterday', () => {
  const now = new Date(2026, 2, 9, 0, 30).getTime()
  expect(getPreviousScheduledTaskRunAtBlock({ ...midnight, timesOfDay: ['12:00'] }, now)).toBe(new Date(2026, 2, 8, 12).getTime())
})
