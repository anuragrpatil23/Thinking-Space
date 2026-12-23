import { beforeEach, expect, it, vi } from 'vitest'

// The start arms wakes for every schedule after the window is open, so one can be saved or deleted
// in the middle of it. What the person did last is what must be left with pmset.

const mac = vi.hoisted(() => ({ wakes: [] as { at: string; owner: string }[] }))
vi.mock('child_process', () => {
  const execFile = (_file: string, args: string[], _options: unknown, done: (error: Error | null, out?: { stdout: string }) => void) => {
    setTimeout(() => {
      if (args[1] === 'wake') mac.wakes.push({ at: args[2], owner: args[3] })
      if (args[1] === 'cancel') mac.wakes = mac.wakes.filter((wake) => !(wake.at === args[3] && wake.owner === args[4]))
      done(null, { stdout: `Scheduled power events:\n${mac.wakes.map((wake, i) => ` [${i}]  wake at ${wake.at} by '${wake.owner}'`).join('\n')}\n` })
    }, 1)
  }
  return { execFile, default: { execFile } }
})
vi.mock('../electron/src/lego_blocks/childProcessCwdBlock', () => ({ resolveChildCwdBlock: () => '/' }))

const { armAllPmsetWakesBlock, armPmsetWakesForScheduleBlock, cancelPmsetWakesForLabelBlock } = await import('../electron/src/lego_blocks/pmsetWakeBlock')
type Spec = Parameters<typeof armPmsetWakesForScheduleBlock>[0]
const job = (label: string, hour: number) => ({ key: label, label, enabled: true, managedBy: 'thinking-space', schedule: { kind: 'calendar', entries: [{ hour, minute: 30 }] } }) as unknown as Spec
const wakesOf = (label: string) => mac.wakes.filter((wake) => wake.owner.endsWith(label)).map((wake) => wake.at.split(' ')[1])

beforeEach(() => { mac.wakes = [] })

it('a schedule saved at another hour while the start arms them wakes at the new hour only', async () => {
  const all = armAllPmsetWakesBlock(() => [job('a', 3), job('b', 4)])
  await vi.waitFor(() => expect(mac.wakes.length).toBeGreaterThan(0))
  await armPmsetWakesForScheduleBlock(job('a', 9))
  await all
  expect(new Set(wakesOf('a'))).toEqual(new Set(['09:29:00']))
  expect(new Set(wakesOf('b'))).toEqual(new Set(['04:29:00']))
})

it('a schedule deleted while the start arms them has no wake left', async () => {
  const all = armAllPmsetWakesBlock(() => [job('a', 3), job('b', 4)])
  await vi.waitFor(() => expect(mac.wakes.length).toBeGreaterThan(0))
  await cancelPmsetWakesForLabelBlock('b')
  await all
  expect(wakesOf('b')).toEqual([])
  expect(wakesOf('a').length).toBeGreaterThan(0)
})
