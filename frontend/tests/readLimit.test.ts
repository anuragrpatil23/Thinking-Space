import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NoAnswerError, withinReadLimit } from '@/services/lego_blocks/units/readLimitBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('gives a file up after fifteen seconds of waiting', async () => {
  const read = withinReadLimit(new Promise(() => {})).catch((error: unknown) => error)
  let ended = false
  void read.then(() => { ended = true })
  await vi.advanceTimersByTimeAsync(14_500)
  expect(ended).toBe(false)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(await read).toBeInstanceOf(NoAnswerError)
})

it('an app that was behind others for an hour still hears the answers that were held with it', async () => {
  let answer = (_text: string) => {}
  const read = withinReadLimit(new Promise<string>(resolve => { answer = resolve }))
  await vi.advanceTimersByTimeAsync(3_500)
  // The page stands still: the clock goes on, no timer fires. At the return those that are due fire once.
  vi.setSystemTime(Date.now() + 3_600_000)
  await vi.advanceTimersByTimeAsync(1_000)
  answer('the note')
  expect(await read).toBe('the note')
})
