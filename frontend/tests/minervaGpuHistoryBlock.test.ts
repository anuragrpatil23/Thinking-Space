import * as fs from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  EMPTY_MINERVA_GPU_STATE,
  MINERVA_GPU_MIN_GAP_MS,
  checkMinervaUserBlock,
  createMinervaGpuHistoryBlock,
  minervaBackoffMsBlock,
  minervaGateBlock,
  minervaPointsBlock,
  minervaSeriesBlock,
  minervaWindowBlock,
  parseMinervaLinesBlock,
} from '../electron/src/lego_blocks/minervaGpuHistoryBlock'

// The rules under test (docs/contracts/SECURITY.md, "Minerva's GPU line"): only the one user's numbers
// are kept from answers that carry every Minerva user; Minerva is asked at most every 15 minutes, only
// for the time after what is stored, and less often after each failure; the files are only appended to.

const ME = 'patila06'
const T0 = Date.UTC(2026, 11, 9, 1, 35)
const MIN = 60_000

/** A panel answer shaped like Grafana's: one frame per user (or per host, for panel 2). */
function answer(frames: Array<{ user?: string; host?: string; name?: string; points: Array<[number, number]> }>) {
  return {
    results: {
      A: {
        frames: frames.map(f => ({
          schema: { name: f.host ? 'lsf' : undefined, fields: [{ name: 'Time', type: 'time' }, { name: f.name ?? 'Value', type: 'number', labels: f.user ? { user: f.user } : { host: f.host } }] },
          data: { values: [f.points.map(p => p[0]), f.points.map(p => p[1])] },
        })),
      },
    },
  }
}

describe('minervaSeriesBlock: our numbers only', () => {
  it('keeps the user-labelled frame and nobody else', () => {
    const body = answer([
      { user: 'someone1', points: [[T0, 99]] },
      { user: ME, points: [[T0, 48.4], [T0 + 10 * MIN, 50]] },
      { user: `${ME}7`, points: [[T0, 1]] },
    ])
    expect(minervaSeriesBlock(body, 'busy', ME)).toEqual([[T0, 48.4], [T0 + 10 * MIN, 50]])
    expect(minervaSeriesBlock(body, 'wasted', ME)).toEqual([[T0, 48.4], [T0 + 10 * MIN, 50]])
  })

  it('finds panel 2 by its field name, since its label is the LSF host', () => {
    const body = answer([
      { host: 'lsf01', name: 'used_gpu_user_someone1', points: [[T0, 7]] },
      { host: 'lsf01', name: `used_gpu_user_${ME}`, points: [[T0 + 2000, 41]] },
      { host: 'lsf01', name: `used_gpu_user_${ME}x`, points: [[T0, 3]] },
    ])
    expect(minervaSeriesBlock(body, 'held', ME)).toEqual([[T0 + 2000, 41]])
    // A host label naming the user is not how panel 2 says whose a frame is.
    expect(minervaSeriesBlock(answer([{ user: ME, points: [[T0, 5]] }]), 'held', ME)).toEqual([])
  })

  it('reads nothing from an answer of the wrong shape, and skips values that are not numbers', () => {
    expect(minervaSeriesBlock(null, 'busy', ME)).toEqual([])
    expect(minervaSeriesBlock({ results: {} }, 'busy', ME)).toEqual([])
    const body = answer([{ user: ME, points: [[T0, 1]] }]) as { results: { A: { frames: Array<{ data: { values: unknown[][] } }> } } }
    body.results.A.frames[0].data.values[1][0] = null
    expect(minervaSeriesBlock(body, 'busy', ME)).toEqual([])
  })

  it('accepts only a plain login name', () => {
    expect(checkMinervaUserBlock(ME)).toBe(ME)
    expect(checkMinervaUserBlock('../x')).toBeNull()
    expect(checkMinervaUserBlock('')).toBeNull()
    expect(checkMinervaUserBlock(3)).toBeNull()
  })
})

describe('minervaWindowBlock and minervaPointsBlock', () => {
  it('starts a week back the first time, then from what is stored, and stops before buckets still filling', () => {
    const now = T0 + 3 * MIN // 01:38
    const first = minervaWindowBlock(EMPTY_MINERVA_GPU_STATE, now)!
    expect(first.to).toBe(T0 - 5 * MIN) // 01:30: the last whole 5 minutes, less 5 for lateness
    expect(first.keepBefore).toBe(T0 - 15 * MIN) // a 10-minute bucket starting before 01:20 has closed
    expect(first.keepBefore - first.from).toBe(7 * 24 * 60 * MIN)
    const next = minervaWindowBlock({ ...EMPTY_MINERVA_GPU_STATE, through: first.keepBefore }, now + 20 * MIN)!
    expect(next.from).toBe(first.keepBefore)
    expect(minervaWindowBlock({ ...EMPTY_MINERVA_GPU_STATE, through: first.keepBefore }, now)).toBeNull()
  })

  it('joins the three panels into one line per 5-minute slot, only inside the window', () => {
    const points = minervaPointsBlock({
      busy: [[T0, 48.444], [T0 + 10 * MIN, 60]],
      wasted: [[T0, 21.2]],
      held: [[T0 + 4000, 40], [T0 + 9000, 41], [T0 + 5 * MIN + 2000, 42], [T0 - 1, 1]],
    }, T0, T0 + 10 * MIN)
    expect(points).toEqual([
      { at: '2026-12-09T01:35', busy_percent: 48.44, wasted_gpus: 21.2, held_gpus: 41 },
      { at: '2026-12-09T01:40', busy_percent: null, wasted_gpus: null, held_gpus: 42 },
    ])
  })
})

describe('the 15-minute limit and the back-off', () => {
  it('refuses within 15 minutes of the last attempt, whatever asked', () => {
    const state = { ...EMPTY_MINERVA_GPU_STATE, lastAttemptAt: T0, nextAllowedAt: T0 + MINERVA_GPU_MIN_GAP_MS }
    expect(minervaGateBlock(state, T0 + 14 * MIN)).toEqual({ ok: false, why: 'too soon' })
    expect(minervaGateBlock(state, T0 + 15 * MIN)).toEqual({ ok: true })
    // Even a state file that lost its nextAllowedAt keeps the 15 minutes.
    expect(minervaGateBlock({ ...state, nextAllowedAt: null }, T0 + 5 * MIN)).toEqual({ ok: false, why: 'too soon' })
  })

  it('waits longer after each failure, up to 12 hours', () => {
    expect([1, 2, 3, 4, 5, 6, 10].map(n => minervaBackoffMsBlock(n) / MIN)).toEqual([30, 60, 120, 240, 480, 720, 720])
    const state = { ...EMPTY_MINERVA_GPU_STATE, lastAttemptAt: T0, failures: 2, nextAllowedAt: T0 + 60 * MIN }
    expect(minervaGateBlock(state, T0 + 30 * MIN)).toEqual({ ok: false, why: 'backing off' })
    expect(minervaGateBlock(state, T0 + 60 * MIN)).toEqual({ ok: true })
  })
})

describe('createMinervaGpuHistoryBlock: storage and fetching', () => {
  let dir: string
  beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'minerva-gpu-')) })
  afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

  /** A pretend Minerva: every panel holds a point every 5 minutes for us and for someone else. */
  function minerva() {
    const asked: Array<{ panel: number; from: number; to: number }> = []
    let down = false
    const fetchFn = (async (url: string, init: { body: string }) => {
      if (down) return new Response('gone', { status: 404 })
      const panel = Number(/panels\/(\d+)\/query/.exec(url)![1])
      const { timeRange } = JSON.parse(init.body) as { timeRange: { from: string; to: string } }
      const from = Number(timeRange.from)
      const to = Number(timeRange.to)
      asked.push({ panel, from, to })
      const times: number[] = []
      for (let t = Math.ceil(from / (5 * MIN)) * 5 * MIN; t <= to; t += 5 * MIN) times.push(t)
      const pts = (v: number) => times.map(t => [t, v] as [number, number])
      const body = panel === 2
        ? answer([{ host: 'lsf01', name: 'used_gpu_user_someone1', points: pts(9) }, { host: 'lsf01', name: `used_gpu_user_${ME}`, points: pts(4) }])
        : answer([{ user: 'someone1', points: pts(77) }, { user: ME, points: pts(panel === 23 ? 55 : 1.5) }])
      return new Response(JSON.stringify(body), { status: 200 })
    }) as unknown as typeof fetch
    return { asked, fetchFn, setDown: (value: boolean) => { down = value } }
  }

  it('stores only our numbers, appends, never asks twice for the same time, and keeps to the 15 minutes', async () => {
    const fake = minerva()
    let now = Date.UTC(2026, 11, 11, 8, 3)
    const block = createMinervaGpuHistoryBlock({ dir: () => dir, fetch: fake.fetchFn, now: () => now })

    const first = await block.sync(ME)
    expect(first.kind).toBe('fetched')
    expect(fake.asked.map(a => a.panel)).toEqual([23, 22, 2])
    const files = (await fs.readdir(dir)).sort()
    expect(files).toEqual(['gpu-fetch-state.json', 'gpu-history-2026-12.jsonl'])
    const text = await fs.readFile(path.join(dir, 'gpu-history-2026-12.jsonl'), 'utf8')
    expect(text).not.toContain('someone1')
    expect(text).not.toContain('77')
    const firstLines = text.trim().split('\n')
    expect(JSON.parse(firstLines[0])).toEqual({ at: '2026-12-04T07:45', busy_percent: 55, wasted_gpus: 1.5, held_gpus: 4 })
    expect(await fs.readFile(path.join(dir, 'gpu-fetch-state.json'), 'utf8')).not.toContain('someone1')

    // Again within 15 minutes, from any trigger: Minerva is not asked.
    now += 10 * MIN
    expect((await block.sync(ME)).kind).toBe('not yet')
    expect(fake.asked).toHaveLength(3)

    // After 15 minutes: asked only from where the files end, and the new lines are appended.
    now += 6 * MIN
    const second = await block.sync(ME)
    expect(second.kind).toBe('fetched')
    expect(fake.asked[3].from).toBe(first.kind === 'fetched' ? first.state.through : -1)
    const after = (await fs.readFile(path.join(dir, 'gpu-history-2026-12.jsonl'), 'utf8')).trim().split('\n')
    expect(after.slice(0, firstLines.length)).toEqual(firstLines)
    expect(after.length).toBeGreaterThan(firstLines.length)
    const ats = after.map(line => (JSON.parse(line) as { at: string }).at)
    expect(new Set(ats).size).toBe(ats.length)

    const read = await block.read(ME, 1)
    expect(read.points.every(p => p.busy_percent === 55 || p.busy_percent === null)).toBe(true)
    expect(read.points.length).toBeGreaterThan(200)
  })

  it('after a failure, waits instead of trying again, and keeps what is stored', async () => {
    const fake = minerva()
    let now = Date.UTC(2026, 11, 11, 8, 3)
    const block = createMinervaGpuHistoryBlock({ dir: () => dir, fetch: fake.fetchFn, now: () => now })
    await block.sync(ME)
    const stored = await fs.readFile(path.join(dir, 'gpu-history-2026-12.jsonl'), 'utf8')

    fake.setDown(true)
    now += 16 * MIN
    const failed = await block.sync(ME)
    expect(failed).toMatchObject({ kind: 'failed', error: "Minerva's GPU dashboard answered 404 for panel 23" })
    expect(failed.kind === 'failed' && failed.state.failures).toBe(1)

    // 16 minutes later the 15 minutes have passed, but the back-off (30 minutes) has not.
    const askedBefore = fake.asked.length
    now += 16 * MIN
    expect(await block.sync(ME)).toMatchObject({ kind: 'not yet', why: 'backing off' })
    expect(fake.asked.length).toBe(askedBefore)
    expect(await fs.readFile(path.join(dir, 'gpu-history-2026-12.jsonl'), 'utf8')).toBe(stored)
    expect((await block.read(ME, 7)).state.lastError).toContain('404')

    fake.setDown(false)
    now += 15 * MIN
    const back = await block.sync(ME)
    expect(back.kind).toBe('fetched')
    expect(back.kind === 'fetched' && back.state.failures).toBe(0)
  })

  it('refuses a different user than the stored history is for, and reads nothing for one', async () => {
    const fake = minerva()
    const block = createMinervaGpuHistoryBlock({ dir: () => dir, fetch: fake.fetchFn, now: () => Date.UTC(2026, 11, 11, 8, 3) })
    await block.sync(ME)
    expect((await block.sync('someone1')).kind).toBe('refused')
    expect((await block.read('someone1', 7)).points).toEqual([])
    expect((await block.sync('../etc')).kind).toBe('refused')
  })

  it('skips lines that are not points', () => {
    const line = JSON.stringify({ at: '2026-12-09T01:35', busy_percent: 1, wasted_gpus: null, held_gpus: 2 })
    expect(parseMinervaLinesBlock(`${line}\nnot json\n${JSON.stringify({ at: 'x' })}\n`)).toHaveLength(1)
  })
})
