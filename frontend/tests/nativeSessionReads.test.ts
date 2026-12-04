import { describe, expect, it } from 'vitest'
import { runNativeSessionReads } from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'

const entry = (relPath: string, size: number) => ({ source: 'claude' as const, relPath, mtime: 0, size })

describe('reading native transcripts', () => {
  it('reads a large transcript only when no other read is in flight, and keeps the order', async () => {
    let inFlight = 0
    let largeWithOthers = false
    const entries = [entry('a', 1_000), entry('big1', 60_000_000), entry('b', 2_000), entry('big2', 30_000_000), entry('c', 3_000)]
    const out = await runNativeSessionReads(entries, async (item) => {
      inFlight += 1
      if (item.size >= 20 * 1024 * 1024 && inFlight > 1) largeWithOthers = true
      await new Promise(resolve => setTimeout(resolve, 1))
      inFlight -= 1
      return item.relPath
    })
    expect(out).toEqual(['a', 'big1', 'b', 'big2', 'c'])
    expect(largeWithOthers).toBe(false)
  })
})
