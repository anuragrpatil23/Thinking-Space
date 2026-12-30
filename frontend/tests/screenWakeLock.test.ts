// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls: boolean[] = []
const { power } = vi.hoisted(() => ({ power: { tell: (_: unknown) => {} } }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'ios' },
  registerPlugin: () => ({
    setEnabled: async ({ enabled }: { enabled: boolean }) => { calls.push(enabled); return { enabled } },
    power: async () => ({ level: 80, charging: false, lowPower: true, brightness: 40 }),
    addListener: async (_: string, tell: (_: unknown) => void) => { power.tell = tell },
  }),
}))
const { SCREEN_AWAKE_WITHOUT_TOUCH_MS, acquireScreenWakeLockBlock } = await import('@/services/lego_blocks/units/screenWakeLockBlock')
const { addPowerSpentBlock, noteDevicePowerBlock, watchDevicePowerBlock } = await import('@/services/lego_blocks/units/devicePowerBlock')

describe('the screen while reading', () => {
  let release = () => {}
  beforeEach(() => { vi.useFakeTimers(); calls.length = 0 })
  afterEach(() => { release(); vi.useRealTimers() })

  it('is held from the first reader to the last', () => {
    const one = acquireScreenWakeLockBlock()
    const two = acquireScreenWakeLockBlock()
    one()
    one()
    expect(calls).toEqual([true])
    two()
    expect(calls).toEqual([true, false])
  })

  it('goes off when nobody has touched it for long, and is held again from the next touch', () => {
    release = acquireScreenWakeLockBlock()
    vi.advanceTimersByTime(SCREEN_AWAKE_WITHOUT_TOUCH_MS - 1)
    expect(calls).toEqual([true])
    vi.advanceTimersByTime(1)
    expect(calls).toEqual([true, false])
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(calls).toEqual([true, false, true])
  })

  it('counts from the last touch, a page inside a book too', () => {
    release = acquireScreenWakeLockBlock()
    vi.advanceTimersByTime(SCREEN_AWAKE_WITHOUT_TOUCH_MS - 1000)
    document.body.dispatchEvent(new Event('ts-reading-presence'))
    vi.advanceTimersByTime(SCREEN_AWAKE_WITHOUT_TOUCH_MS - 1)
    expect(calls).toEqual([true])
    vi.advanceTimersByTime(1)
    expect(calls).toEqual([true, false])
  })

  it('leaves no clock behind', () => {
    acquireScreenWakeLockBlock()()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('the battery over a sitting', () => {
  it('is what it stood at first and last, and says when the charger was in', async () => {
    watchDevicePowerBlock()
    await vi.waitFor(() => expect(addPowerSpentBlock(null)).not.toBeNull())
    let spent = addPowerSpentBlock(null)
    power.tell({ level: 75, charging: false, lowPower: true, brightness: 50 })
    spent = addPowerSpentBlock(spent)
    expect(spent).toEqual({ from: 80, to: 75, lowPower: true, brightness: 50 })
    power.tell({ level: 80, charging: true, lowPower: false, brightness: 50 })
    spent = addPowerSpentBlock(spent)
    power.tell({ level: 80, charging: false, lowPower: false, brightness: 50 })
    expect(addPowerSpentBlock(spent)?.charged).toBe(true)
  })

  it('is left out where the device does not say', () => {
    noteDevicePowerBlock({ level: -1, charging: false, lowPower: false, brightness: 0 })
    expect(addPowerSpentBlock(null)).toBeNull()
  })
})
