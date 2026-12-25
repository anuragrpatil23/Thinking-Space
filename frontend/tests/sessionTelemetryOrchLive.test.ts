import { beforeEach, describe, expect, it, vi } from 'vitest'

// Session telemetry reads the transcripts itself, but only the tail of each (Anurag, 2026-12-04): never a
// whole file, and never the AI Activity snapshot. A tail is read again only when its transcript changed.

const NOW = Date.parse('2026-10-16T12:00:00Z')
const nowSec = NOW / 1000

const state = vi.hoisted(() => ({
  cannotList: false,
  native: [] as { source: string; relPath: string; mtime: number; size: number }[],
  parsed: new Map<string, unknown[]>(),
  tailReads: [] as Array<{ relPath: string; sinceMs: number }>,
  followed: [] as string[],
  reading: 0,
  mostAtOnce: 0,
  vaultChanged: () => undefined as void,
}))

vi.mock('@/services/lego_blocks/units/storageKeyBlock', () => ({ getStoredVaultRoot: () => '/vault' }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({ stat: async () => ({ isDirectory: false, ctime: nowSec - 30 }) }),
  isElectron: () => true,
}))
vi.mock('@/services/lego_blocks/integrations/nativeAiSessionsBlock', () => ({
  nativeAiSourcesAvailable: () => true,
  listNativeAiSessions: async () => { if (state.cannotList) throw new Error('no answer'); return state.native },
  followTranscriptBlock: (_source: string, relPath: string, sinceMs: number) => {
    state.followed.push(relPath)
    return { read: async () => {
      state.tailReads.push({ relPath, sinceMs })
      state.reading += 1
      state.mostAtOnce = Math.max(state.mostAtOnce, state.reading)
      await Promise.resolve()
      state.reading -= 1
      return state.parsed.get(relPath) ?? []
    } }
  },
  runNativeSessionReads: async <R,>(entries: unknown[], worker: (entry: never) => Promise<R>) => {
    const out: R[] = []
    for (const entry of entries) out.push(await worker(entry as never))
    return out
  },
}))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', () => ({
  subscribeExternalVaultChangesBlock: (handler: () => void) => { state.vaultChanged = handler; return () => undefined },
}))

import { catchUpSessionTelemetry, loadSessionTelemetry, subscribeSessionTelemetry } from '@/services/orchestrators/sessionTelemetryOrch'

const iso = (sec: number) => new Date(sec * 1000).toISOString()
const row = (relPath: string, mtime: number, touched: string[]) => ({
  path: `native/claude/${relPath}`, mtime, topic: relPath, source: 'claude',
  startedIso: iso(nowSec - 600), endedIso: iso(mtime), touchedPaths: touched,
})

describe('session telemetry from transcript tails', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    state.parsed.clear()
    state.tailReads = []
    state.followed = []
    state.mostAtOnce = 0
  })

  it('reads only the tail of each recent transcript, and again only when it changed', async () => {
    state.native = [
      { source: 'claude', relPath: 'a.jsonl', mtime: nowSec - 300, size: 150 * 1024 * 1024 },
      { source: 'claude', relPath: 'b.jsonl', mtime: nowSec - 5, size: 1_000 },
    ]
    state.parsed.set('a.jsonl', [row('a.jsonl', nowSec - 300, ['/vault/a.md'])])
    state.parsed.set('b.jsonl', [row('b.jsonl', nowSec - 5, ['/vault/b.md', '/vault/new.md'])])

    const t = await loadSessionTelemetry({ force: true })
    expect(state.tailReads.map(read => read.relPath).sort()).toEqual(['a.jsonl', 'b.jsonl'])
    // Each read starts at the window's edge, twelve hours back, never at the file's start.
    expect(state.tailReads.every(read => read.sinceMs === NOW - 12 * 60 * 60 * 1000)).toBe(true)
    expect([...t!.all.files.keys()].sort()).toEqual(['a.md', 'b.md', 'new.md'])

    // Nothing changed: no second read.
    await loadSessionTelemetry({ force: true })
    expect(state.tailReads).toHaveLength(2)

    // One transcript moved: only it is read again.
    state.native = [state.native[0], { ...state.native[1], mtime: nowSec - 1 }]
    await loadSessionTelemetry({ force: true })
    expect(state.tailReads).toHaveLength(3)
    expect(state.tailReads[2].relPath).toBe('b.jsonl')
    // Read on, not started again.
    expect(state.followed.filter(relPath => relPath === 'b.jsonl')).toHaveLength(1)
  })

  it('keeps what it knew while the transcripts cannot be listed', async () => {
    state.native = [{ source: 'claude', relPath: 'd.jsonl', mtime: nowSec - 5, size: 1 }]
    state.parsed.set('d.jsonl', [row('d.jsonl', nowSec - 5, ['/vault/d.md'])])
    await loadSessionTelemetry({ force: true })
    state.cannotList = true
    const kept = await loadSessionTelemetry({ force: true })
    state.cannotList = false
    expect([...kept?.all.files.keys() ?? []]).toContain('d.md')
  })

  it('leaves out transcripts older than its window', async () => {
    state.native = [{ source: 'claude', relPath: 'old.jsonl', mtime: nowSec - 2 * 24 * 3600, size: 1_000 }]
    await loadSessionTelemetry({ force: true })
    expect(state.tailReads).toEqual([])
  })

  it('never loads twice at the same time, and still looks once more after a change during a load', async () => {
    state.native = [{ source: 'claude', relPath: 'c.jsonl', mtime: nowSec - 9, size: 1 }]
    const first = loadSessionTelemetry({ force: true })
    state.native = [{ source: 'claude', relPath: 'c.jsonl', mtime: nowSec - 1, size: 2 }]
    const later = [loadSessionTelemetry({ force: true }), loadSessionTelemetry({ force: true })]
    expect(later[0]).toBe(later[1])
    await Promise.all([first, ...later])
    expect(state.mostAtOnce).toBe(1)
  })

  it('reads nothing while nobody sees it, and catches up when it is seen again', async () => {
    vi.useRealTimers()
    vi.useFakeTimers({ now: NOW })
    let isSeen = false
    const listener = vi.fn()
    const stop = subscribeSessionTelemetry(listener, () => isSeen)
    state.native = [{ source: 'claude', relPath: 'd.jsonl', mtime: nowSec - 2, size: 5 }]
    state.vaultChanged()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(state.tailReads).toEqual([])
    isSeen = true
    catchUpSessionTelemetry()
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1))
    expect(state.tailReads).toHaveLength(1)
    catchUpSessionTelemetry()
    await vi.advanceTimersByTimeAsync(100)
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
  })
})
