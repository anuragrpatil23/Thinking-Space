/**
 * How much of the plan's session and weekly limits one session used.
 *
 * Both providers only ever report an *account-wide* percentage — "the week is
 * at 57%" — as a whole number. Nothing says who spent it. This block turns a
 * stream of those readings into a ledger of "this session moved the meter by
 * this much", and it does so by MEASURING rather than estimating:
 *
 *   - The meter shows whole points, so a point is made of everything spent since
 *     the meter last moved, and is shared by everyone who spent then. (Given to
 *     whoever was spending when it showed, 12% of a month's points landed on the
 *     wrong session; shared, under 2%, on real spend with a made-up meter.)
 *   - A movement of several points: only its first can hold spend from before the
 *     reading before, or the meter would have moved then. The rest belongs to
 *     those who spent since that reading.
 *   - One spender takes it all: no rate, no model table, nothing to calibrate.
 *     Several are divided by spend, weighted per model. That is the only place a
 *     rate appears, and those sessions are marked `approx`.
 *   - A meter that goes down is not use, whatever it goes down to.
 *
 * A single dollars-per-percent rate was the first design and it is wrong: the
 * same dollar moved the 5-hour meter ~40% further on one Opus generation than
 * the next, measured on the author's own log. Rates here are therefore fitted
 * per model, from the single-spender intervals of the very data being split,
 * and used for nothing but dividing an overlap.
 *
 * Rounding does not accumulate. Summing a session's movements telescopes to
 * (last reading − first), so the error is under one point per limit window the
 * session touches, however many samples lie between.
 *
 * What this cannot see: spend that never reaches these logs — a chat on
 * claude.ai, a machine whose capture is not mirrored into the vault. Movement
 * with no local spender is filed as unattributed (`sid: null`) rather than
 * handed to whoever happened to report it; absence is not evidence.
 *
 * Pure: no I/O, no clock. Sources are parsed into `LimitSampleBlock` by the
 * functions at the bottom; everything else works on that one shape.
 */

export type LimitWindowKindBlock = 'session' | 'weekly'

/** One reading of the account-wide meters, taken while `sid` was running. */
export interface LimitSampleBlock {
  /** Epoch seconds. */
  t: number
  /** Base session id (no window suffix), lowercase. */
  sid: string
  /** Short-window used %, or null when the source had none to report. */
  session: number | null
  sessionResetsAt: number | null
  /** Long-window used %. */
  weekly: number | null
  weeklyResetsAt: number | null
  /**
   * The session's own cumulative spend at this moment, in whatever unit the
   * provider offers — list-price dollars for Claude, tokens for Codex. Only
   * ever compared within one provider, so the unit never has to agree.
   */
  spend: number | null
  model: string | null
}

export interface LimitLedgerEntryBlock {
  /** Epoch seconds of the reading that revealed the movement. */
  t: number
  /** The session it belongs to, or null when no local session spent. */
  sid: string | null
  kind: LimitWindowKindBlock
  /** Percentage points. Fractional only when an overlap was split. */
  pct: number
  /** True when this share came from dividing an overlap. */
  split: boolean
  /**
   * When the window this movement belongs to resets, epoch seconds, or null
   * when its readings carried no reset time. Movements with one value make up
   * one window's use: past 100% when the provider wiped the meter early and it
   * filled again.
   */
  resetsAt: number | null
}

export interface LimitLedgerBlock {
  entries: LimitLedgerEntryBlock[]
  /** sid → times (epoch seconds, ascending) it reported a real meter value. */
  readingTimes: Map<string, number[]>
}

export interface SessionLimitShareBlock {
  /** Points of the short window. Exceeds 100 when a sitting spans several. */
  sessionPct: number
  /** Points of the weekly window. */
  weeklyPct: number
  /** True when any part was split from an overlap rather than measured. */
  approx: boolean
}

const WINDOW_SECONDS_BLOCK: Record<LimitWindowKindBlock, number> = {
  session: 5 * 60 * 60,
  weekly: 7 * 24 * 60 * 60,
}

/**
 * Two reset times this close are the same window. A real new window resets at
 * least a full window later, so ten minutes cannot merge two of them, and it
 * absorbs sources that derive the reset from "seconds remaining".
 */
const SAME_WINDOW_TOLERANCE_S_BLOCK = 10 * 60

/** A per-model rate needs this much observed movement before it is trusted. */
const MIN_RATE_EVIDENCE_PCT_BLOCK = 5

/**
 * Longest gap between two of a session's samples that is still read as steady
 * spending. The status line samples a working session at least every five
 * minutes, so a longer silence means it sat idle and the spend came at the end
 * — spreading it evenly across the gap would hand slivers of every other
 * session's movement to one that was not running.
 */
const STEADY_SPEND_GAP_S_BLOCK = 30 * 60

interface SpendPointBlock {
  t: number
  cum: number
}

interface SessionCurveBlock {
  sid: string
  points: SpendPointBlock[]
  /** Time of a first sample that arrived already carrying spend. */
  unknownStartAt: number | null
  models: Array<{ t: number; model: string }>
  firstT: number
  lastT: number
}

/**
 * Cumulative spend per session, made monotonic.
 *
 * A resumed session restarts its counter, so a drop is read as a restart and
 * the new figure is added on rather than subtracted.
 */
function buildCurvesBlock(samples: LimitSampleBlock[]): SessionCurveBlock[] {
  const bySid = new Map<string, SessionCurveBlock & { lastRaw: number }>()
  for (const s of samples) {
    let curve = bySid.get(s.sid)
    if (!curve) {
      curve = {
        sid: s.sid,
        points: [],
        unknownStartAt: null,
        models: [],
        firstT: s.t,
        lastT: s.t,
        lastRaw: 0,
      }
      bySid.set(s.sid, curve)
    }
    curve.lastT = s.t
    if (s.model) {
      const last = curve.models[curve.models.length - 1]
      if (!last || last.model !== s.model) curve.models.push({ t: s.t, model: s.model })
    }
    if (s.spend == null || !Number.isFinite(s.spend) || s.spend < 0) continue
    if (curve.points.length === 0) {
      // Spend that predates our first look at the session: we know how much,
      // not when. It lands in whichever interval contains this sample, and that
      // interval is kept out of rate fitting.
      if (s.spend > 0) curve.unknownStartAt = s.t
      curve.points.push({ t: s.t, cum: s.spend })
    } else {
      const prev = curve.points[curve.points.length - 1]
      const step = s.spend >= curve.lastRaw ? s.spend - curve.lastRaw : s.spend
      curve.points.push({ t: s.t, cum: prev.cum + step })
    }
    curve.lastRaw = s.spend
  }
  return Array.from(bySid.values()).sort((a, b) => a.firstT - b.firstT)
}

/**
 * Spend so far at `t`: zero before the first sample, linear between samples
 * that are close together, and a step at the later sample when they are not.
 */
function cumAtBlock(curve: SessionCurveBlock, t: number): number {
  const pts = curve.points
  if (pts.length === 0 || t < pts[0].t) return 0
  let lo = 0
  let hi = pts.length - 1
  if (t >= pts[hi].t) return pts[hi].cum
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (pts[mid].t <= t) lo = mid
    else hi = mid
  }
  const a = pts[lo]
  const b = pts[hi]
  if (b.t - a.t > STEADY_SPEND_GAP_S_BLOCK) return a.cum
  return a.cum + ((b.cum - a.cum) * (t - a.t)) / (b.t - a.t)
}

function modelAtBlock(curve: SessionCurveBlock, t: number): string | null {
  let model: string | null = curve.models[0]?.model ?? null
  for (const m of curve.models) {
    if (m.t > t) break
    model = m.model
  }
  return model
}

interface IntervalBlock {
  t: number
  kind: LimitWindowKindBlock
  delta: number
  /** True when the reading opened a window we had not seen before. */
  fresh: boolean
  /** The window's reset time, as first seen (epoch seconds), or null. */
  resetsAt: number | null
  /** Who spent since the reading before. */
  spenders: SpenderBlock[]
  /** Who spent since the meter last moved. The meter shows whole points, so the
   *  first point of a movement is made of all of it. */
  since: SpenderBlock[]
}

interface SpenderBlock {
  sid: string
  spend: number
  model: string | null
  uncertain: boolean
}

/** Spend from before our first look at a session is counted in the reading that
 *  first shows it, and never carried into a later one: `carriedTo` is where the
 *  reading's own interval starts. */
function spendersBetweenBlock(curves: SessionCurveBlock[], from: number, to: number, carriedTo = from): SpenderBlock[] {
  const out: SpenderBlock[] = []
  for (const curve of curves) {
    const { unknownStartAt } = curve
    const start = unknownStartAt != null && unknownStartAt > from && unknownStartAt <= carriedTo ? unknownStartAt : from
    const spend = cumAtBlock(curve, to) - cumAtBlock(curve, start)
    if (!(spend > 0)) continue
    out.push({
      sid: curve.sid,
      spend,
      model: modelAtBlock(curve, to),
      uncertain: unknownStartAt != null && unknownStartAt > start && unknownStartAt <= to,
    })
  }
  return out
}

/**
 * A drop this far below the high-water mark, inside one window, may be the
 * provider wiping the meter early without moving its reset time (seen on
 * 2026-10-21: weekly 66% → 0%, reset still three days out). Stale readings
 * from idle sessions dip by a few points, never this far without also failing
 * the freshness and confirmation checks below.
 */
const IN_PLACE_RESET_DROP_BLOCK = 20

/**
 * After an in-place reset, a jump larger than this back into the old window's
 * range is presumed to be an echo of a pre-reset value until the same session
 * confirms it.
 */
const ECHO_JUMP_BLOCK = 10

interface WindowInstanceBlock {
  resetsAt: number | null
  hwm: number
  /** A fresh reading far below `hwm`, waiting for its session to confirm it. */
  pendingReset?: { sid: string; value: number }
  /** Set once the meter was wiped in place: the highest value before the wipe. */
  echoCeiling?: number
  /** A big post-reset jump into the echo range, waiting for confirmation. */
  pendingJump?: { sid: string; value: number }
}

/**
 * Movement revealed by one reading of a window we already know. Mutates the
 * instance's high-water mark and in-place reset state.
 *
 * `fresh` means the reading's session spent since its previous sample, so the
 * value came from a new response rather than an idle status line re-showing an
 * old one. Only fresh readings can wipe the meter, and after a wipe only fresh
 * ones can move it while it is still below the pre-wipe peak.
 */
function knownWindowDeltaBlock(
  instance: WindowInstanceBlock,
  value: number,
  sid: string,
  fresh: boolean,
): number {
  if (value < instance.hwm - IN_PLACE_RESET_DROP_BLOCK) {
    if (!fresh) return 0
    if (instance.pendingReset?.sid === sid) {
      // The same session read low twice in a row: the provider really lowered the
      // meter. That is not use, and neither is the level it was lowered to, which
      // need not be zero (2026-12-10: 94% → 44%, counted as 44 points nobody
      // spent). Only what it rose since the first low reading is.
      const rose = Math.max(0, value - instance.pendingReset.value)
      instance.echoCeiling = Math.max(instance.hwm, instance.echoCeiling ?? 0)
      instance.hwm = value
      instance.pendingReset = undefined
      instance.pendingJump = undefined
      return rose
    }
    instance.pendingReset = { sid, value }
    return 0
  }
  if (fresh && instance.pendingReset?.sid === sid) instance.pendingReset = undefined

  const ceiling = instance.echoCeiling
  if (ceiling != null && value <= ceiling) {
    if (!fresh) return 0
    if (value > instance.hwm + ECHO_JUMP_BLOCK) {
      const pending = instance.pendingJump
      if (pending?.sid !== sid || value < pending.value - ECHO_JUMP_BLOCK) {
        instance.pendingJump = { sid, value }
        return 0
      }
    }
    if (instance.pendingJump?.sid === sid) instance.pendingJump = undefined
  }

  // High-water mark, so a meter that dips a point and recovers is not counted
  // twice.
  const delta = Math.max(0, value - instance.hwm)
  instance.hwm = Math.max(instance.hwm, value)
  return delta
}

/**
 * Walk one meter's readings in time order and emit, for each, how far the
 * meter moved and which sessions spent while it did.
 */
function intervalsForKindBlock(
  samples: LimitSampleBlock[],
  curves: SessionCurveBlock[],
  kind: LimitWindowKindBlock,
): IntervalBlock[] {
  const out: IntervalBlock[] = []
  // Recently seen windows, newest last. A list rather than a single "previous"
  // because readings from two accounts can interleave in one timeline, and each
  // alternation would otherwise look like a brand-new window opening at its
  // full value.
  const instances: WindowInstanceBlock[] = []
  let prevT: number | null = null
  // When the meter last moved, and the window that reading was of.
  let movedT = -Infinity
  let lastInstance: WindowInstanceBlock | null = null

  let nextCurve = 0
  let active: SessionCurveBlock[] = []

  // sid → its spend at its previous sample, to tell a new response's reading
  // from an idle status line re-showing an old one.
  const lastSpend = new Map<string, number>()

  for (const s of samples) {
    const prevSpend = lastSpend.get(s.sid)
    // Changed rather than grew: a resumed session's counter restarts lower. `/usage` is asked anew each time, so it is never an old value.
    const isNewReading = s.sid === USAGE_COMMAND_SAMPLE_SID_BLOCK || (s.spend != null && prevSpend != null && s.spend !== prevSpend)
    if (s.spend != null && Number.isFinite(s.spend)) lastSpend.set(s.sid, s.spend)

    const value = kind === 'session' ? s.session : s.weekly
    if (value == null || !Number.isFinite(value)) continue
    const resetsAt = kind === 'session' ? s.sessionResetsAt : s.weeklyResetsAt

    if (prevT == null) {
      // The first reading has nothing before it to measure against.
      prevT = movedT = s.t
      lastInstance = { resetsAt, hwm: value }
      instances.push(lastInstance)
      continue
    }

    let instance = instances.find((w) =>
      resetsAt != null && w.resetsAt != null
        ? Math.abs(w.resetsAt - resetsAt) <= SAME_WINDOW_TOLERANCE_S_BLOCK
        : // No reset time to compare (a status line without jq): a clear drop is
          // another window and anything else the same one.
          w === instances[instances.length - 1] && value >= w.hwm - 5,
    )

    const heldBefore = instance?.hwm ?? 0
    let delta = 0
    let lower = prevT
    let fresh = false
    if (instance) {
      delta = knownWindowDeltaBlock(instance, value, s.sid, isNewReading)
    } else {
      fresh = true
      const startedAt = resetsAt != null ? resetsAt - WINDOW_SECONDS_BLOCK[kind] : null
      // One account's windows never overlap: the next opens only after the
      // last has reset. So a new window that began after every window we know
      // of had ended is a rollover, it started from zero, and its first value
      // is all movement. One that overlaps a window we were already tracking
      // is something else — a second account's meter, or a window that was
      // running before the log began — with a past we never saw, and it
      // contributes nothing until it moves again. Reset times are rounded by
      // the provider, hence the hour of slack; an empty window constrains
      // nothing, since movement from zero is new whoever's it is.
      // Without a reset time of its own, a window is known to be new only when
      // every one before it is known to have ended; else its first value may be
      // what a lowered meter was left at, and counts for nothing.
      const restarted =
        startedAt != null
          ? !instances.some((w) => w.hwm > 0 && w.resetsAt != null && w.resetsAt > startedAt + 3600)
          : instances.every((w) => w.resetsAt != null && w.resetsAt <= s.t)
      if (restarted) {
        delta = Math.max(0, value)
        // Clamped to now: a reset time that implies a start in the future
        // (a window of some other length) must not push the bound past the
        // reading itself.
        if (startedAt != null) lower = Math.min(s.t, Math.max(prevT, startedAt))
      }
      instance = { resetsAt, hwm: value }
      instances.push(instance)
      if (instances.length > 64) instances.shift()
    }

    while (nextCurve < curves.length && curves[nextCurve].firstT <= s.t) {
      active.push(curves[nextCurve])
      nextCurve += 1
    }
    // Another window's reading in between (a second account) ends the stretch:
    // what was spent before it may be the other meter's.
    const from = fresh || instance !== lastInstance ? lower : Math.min(lower, movedT)
    if (active.some((c) => c.lastT < from)) active = active.filter((c) => c.lastT >= from)

    const spenders = spendersBetweenBlock(active, lower, s.t)
    const since = delta > 0 && from < lower ? spendersBetweenBlock(active, from, s.t, lower) : spenders
    // A reading that moved nothing says something only where one session spent (`fitRatesBlock`).
    if (delta > 0 || (!fresh && spenders.length === 1)) out.push({ t: s.t, kind, delta, fresh, resetsAt: instance.resetsAt, spenders, since })
    if (delta > 0 || instance !== lastInstance || instance.hwm < heldBefore) movedT = s.t
    lastInstance = instance
    prevT = s.t
  }
  return out
}

type RateTableBlock = Map<string, number>

const rateKeyBlock = (kind: LimitWindowKindBlock, model: string | null): string =>
  `${kind}|${model ?? ''}`

/** All models pooled — the fallback for one too new to have its own rate. */
const POOLED_MODEL_BLOCK = '*'

const rateForBlock = (
  rates: RateTableBlock,
  kind: LimitWindowKindBlock,
  model: string | null,
): number | undefined =>
  rates.get(rateKeyBlock(kind, model)) ?? rates.get(rateKeyBlock(kind, POOLED_MODEL_BLOCK))

/**
 * Points of meter per unit of spend, per model, from intervals where only one
 * session spent. Intervals with no movement count too — leaving them out would
 * fit the rate only to the moments the integer happened to tick over.
 */
function fitRatesBlock(intervals: IntervalBlock[], prior?: RateTableBlock): RateTableBlock {
  const sums = new Map<string, { pct: number; spend: number }>()
  for (const interval of intervals) {
    if (interval.fresh || interval.spenders.length !== 1) continue
    const [only] = interval.spenders
    if (only.uncertain) continue
    // Second pass: leave out intervals the first fit says were mostly someone
    // else's usage, so one overnight jump cannot inflate the rate it is then
    // judged against.
    const expected = prior ? rateForBlock(prior, interval.kind, only.model) : undefined
    if (expected !== undefined && isOutsideUsageBlock(interval.delta, only.spend * expected)) continue
    for (const model of [only.model, POOLED_MODEL_BLOCK]) {
      const key = rateKeyBlock(interval.kind, model)
      const sum = sums.get(key) ?? { pct: 0, spend: 0 }
      sum.pct += interval.delta
      sum.spend += only.spend
      sums.set(key, sum)
    }
  }
  const rates: RateTableBlock = new Map()
  for (const [key, sum] of sums) {
    if (sum.pct >= MIN_RATE_EVIDENCE_PCT_BLOCK && sum.spend > 0) rates.set(key, sum.pct / sum.spend)
  }
  return rates
}

/**
 * Whether a movement is far more than the local spend accounts for. Generous
 * on purpose — three times the expectation plus two points of rounding — so
 * ordinary variation in how a model meters never trips it.
 */
function isOutsideUsageBlock(delta: number, expectedPct: number): boolean {
  return delta > expectedPct * 3 + 2
}

/**
 * Build the ledger from every reading we have for ONE provider.
 *
 * Feed it one provider at a time: the meters are per account, and two
 * providers' readings in one timeline would be measured against each other.
 */
export function buildLimitLedgerBlock(input: LimitSampleBlock[]): LimitLedgerBlock {
  const samples = [...input].sort((a, b) => a.t - b.t)
  const curves = buildCurvesBlock(samples)

  const readingTimes = new Map<string, number[]>()
  for (const s of samples) {
    if (s.session == null && s.weekly == null) continue
    const times = readingTimes.get(s.sid)
    if (times) times.push(s.t)
    else readingTimes.set(s.sid, [s.t])
  }

  const intervals = [
    ...intervalsForKindBlock(samples, curves, 'session'),
    ...intervalsForKindBlock(samples, curves, 'weekly'),
  ]
  const rates = fitRatesBlock(intervals, fitRatesBlock(intervals))

  const entries: LimitLedgerEntryBlock[] = []
  for (const interval of intervals) {
    const { t, kind, delta, spenders, since, resetsAt } = interval
    if (!(delta > 0)) continue
    // What was spent before the reading before can be at most one point of this
    // movement, or the meter would have moved then. So the first point is shared
    // by everyone who spent since it last moved, and the rest by those who spent
    // since the reading before. Several points when nobody spent since then came
    // from elsewhere, all of them.
    const shared = since === spenders || (spenders.length === 0 && delta > 1) ? 0 : Math.min(1, delta)
    const parts = [
      { points: shared, by: since },
      { points: delta - shared, by: spenders },
    ].filter((part) => part.points > 0)

    const pctBySid = new Map<string | null, number>()
    const add = (sid: string | null, pct: number) => {
      if (pct > 0) pctBySid.set(sid, (pctBySid.get(sid) ?? 0) + pct)
    }
    for (const { points, by } of parts) {
      const byRates = by.map((s) => rateForBlock(rates, kind, s.model))
      const allRated = byRates.every((r) => r !== undefined)
      // Mixing rated and unrated spenders would compare points against raw spend,
      // so one missing rate drops the whole part back to plain spend.
      const weights = by.map((s, i) => (allRated ? s.spend * (byRates[i] as number) : s.spend))
      const total = weights.reduce((a, b) => a + b, 0)
      // Movement far beyond what the local spend explains came from somewhere
      // these logs cannot see. Only judged when every spender has a rate —
      // otherwise there is no expectation to exceed. A spender whose start is
      // unknown still counts: its spend here is at most what we assumed, so the
      // expectation is an upper bound and the test only gets more lenient.
      const attributable =
        by.length === 0 ? 0 : allRated && isOutsideUsageBlock(points, total) ? total : points
      add(null, points - attributable)
      by.forEach((s, i) => add(s.sid, total > 0 ? (attributable * weights[i]) / total : 0))
    }
    const split = pctBySid.size > 1
    for (const [sid, pct] of pctBySid) entries.push({ t, sid, kind, pct, split: split && sid !== null, resetsAt })
  }

  entries.sort((a, b) => a.t - b.t)
  return { entries, readingTimes }
}

/** A sitting to look up: its full id, the session it belongs to, when it began. */
export interface LimitShareWindowBlock {
  id: string
  baseSid: string
  startMs: number
}

/**
 * Per-sitting shares.
 *
 * One transcript can be several sittings (an idle gap splits it), all reporting
 * under the same session id, so a movement goes to the sitting that was running
 * when it was read — the last one to start at or before it.
 *
 * A sitting with no reading of its own is left OUT of the result rather than
 * given zeros: a session from before the capture existed did not use 0% of the
 * week, we simply never measured it.
 */
export function buildSessionShareIndexBlock(
  ledger: LimitLedgerBlock,
  windows: LimitShareWindowBlock[],
): Map<string, SessionLimitShareBlock> {
  const bySid = new Map<string, LimitShareWindowBlock[]>()
  for (const w of windows) {
    const list = bySid.get(w.baseSid)
    if (list) list.push(w)
    else bySid.set(w.baseSid, [w])
  }
  for (const list of bySid.values()) list.sort((a, b) => a.startMs - b.startMs)

  const windowAt = (sid: string, t: number): LimitShareWindowBlock | null => {
    const list = bySid.get(sid)
    if (!list) return null
    let found = list[0]
    for (const w of list) {
      if (w.startMs <= t * 1000) found = w
      else break
    }
    return found
  }

  const out = new Map<string, SessionLimitShareBlock>()
  for (const [sid, times] of ledger.readingTimes) {
    for (const t of times) {
      const w = windowAt(sid, t)
      if (w && !out.has(w.id)) out.set(w.id, { sessionPct: 0, weeklyPct: 0, approx: false })
    }
  }
  for (const entry of ledger.entries) {
    if (entry.sid == null) continue
    const w = windowAt(entry.sid, entry.t)
    if (!w) continue
    const share = out.get(w.id) ?? { sessionPct: 0, weeklyPct: 0, approx: false }
    if (entry.kind === 'session') share.sessionPct += entry.pct
    else share.weeklyPct += entry.pct
    if (entry.split) share.approx = true
    out.set(w.id, share)
  }
  return out
}

/** Sum of the shares that exist; null when none of them were measured. */
export function sumLimitSharesBlock(
  shares: Array<SessionLimitShareBlock | undefined>,
): SessionLimitShareBlock | null {
  let total: SessionLimitShareBlock | null = null
  for (const share of shares) {
    if (!share) continue
    total ??= { sessionPct: 0, weeklyPct: 0, approx: false }
    total.sessionPct += share.sessionPct
    total.weeklyPct += share.weeklyPct
    total.approx ||= share.approx
  }
  return total
}

function pctLabelBlock(pct: number): string {
  // The meter is whole points, so anything under half of one is "less than a
  // point", not zero — the session did run.
  return pct < 0.5 ? '<1%' : `${Math.round(pct)}%`
}

/**
 * The two phrases a row shows.
 *
 * The short window is phrased as "a session window" rather than as a share of
 * *the* limit because a long sitting crosses several of them: 150 points is one
 * and a half windows, not an impossible 150%.
 */
export function formatLimitShareBlock(share: SessionLimitShareBlock): {
  session: string
  weekly: string
} {
  return {
    session:
      share.sessionPct >= 100
        ? `${(share.sessionPct / 100).toFixed(1)} session windows`
        : `${pctLabelBlock(share.sessionPct)} of a session window`,
    weekly: `${pctLabelBlock(share.weeklyPct)} of the week`,
  }
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

const numberOrNullBlock = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/** Stands in for a session id on a row taken from `/usage`; see below. */
export const USAGE_COMMAND_SAMPLE_SID_BLOCK = 'usage-command'

/**
 * Rows of the Claude usage log (`ai-usage-log/claude/<month>.jsonl`), as the
 * status line writes them.
 *
 * Three row shapes exist, matching the script's three ways of building one:
 * the jq projection, the no-jq projection (percentages only), and the raw
 * payload under a `payload` key. Rows that name no session are dropped — there
 * is nobody to attribute them to, and the next row that does will carry the
 * same account-wide value.
 *
 * The exception is a row the app wrote from Claude Code's `/usage`
 * (`src: 'usage-command'`), taken when no status line is reporting — the
 * desktop app never runs one, so for someone who works only there these are
 * the only readings. They name no session and carry no spend, so they mark how
 * far the meter moved without ever being a spender: what they reveal is
 * attributed to the sessions that did spend, or filed as unattributed.
 */
export function parseClaudeUsageLogBlock(text: string): LimitSampleBlock[] {
  const out: LimitSampleBlock[] = []
  const seen = new Map<string, Set<number>>()
  // Line by line, and a line that was here already is not parsed again: the log is megabytes, and
  // the mirror holds most of it a second time.
  const lines = new Set<string>()
  for (let from = 0, to = 0; from <= text.length; from = to + 1) {
    to = text.indexOf('\n', from)
    if (to < 0) to = text.length
    const line = text.slice(from, to)
    if (!line || lines.has(line)) continue
    lines.add(line)
    let row: Record<string, unknown>
    try {
      row = JSON.parse(line) as Record<string, unknown>
    } catch {
      continue
    }
    const t = numberOrNullBlock(row.t)
    if (t == null) continue

    let sample: LimitSampleBlock
    const payload = row.payload as Record<string, unknown> | undefined
    if (payload && typeof payload === 'object') {
      const limits = (payload.rate_limits ?? {}) as Record<string, Record<string, unknown> | undefined>
      sample = {
        t,
        sid: typeof payload.session_id === 'string' ? payload.session_id : '',
        session: numberOrNullBlock(limits.five_hour?.used_percentage),
        sessionResetsAt: numberOrNullBlock(limits.five_hour?.resets_at),
        weekly: numberOrNullBlock(limits.seven_day?.used_percentage),
        weeklyResetsAt: numberOrNullBlock(limits.seven_day?.resets_at),
        spend: numberOrNullBlock((payload.cost as Record<string, unknown> | undefined)?.total_cost_usd),
        model:
          typeof (payload.model as Record<string, unknown> | undefined)?.id === 'string'
            ? ((payload.model as Record<string, unknown>).id as string)
            : null,
      }
    } else {
      sample = {
        t,
        sid:
          typeof row.sid === 'string'
            ? row.sid
            : row.src === USAGE_COMMAND_SAMPLE_SID_BLOCK
              ? USAGE_COMMAND_SAMPLE_SID_BLOCK
              : '',
        session: numberOrNullBlock(row.fh),
        sessionResetsAt: numberOrNullBlock(row.fhr),
        weekly: numberOrNullBlock(row.sd),
        weeklyResetsAt: numberOrNullBlock(row.sdr),
        spend: numberOrNullBlock(row.cost),
        model: typeof row.model === 'string' ? row.model : null,
      }
    }
    if (!sample.sid) continue
    sample.sid = sample.sid.toLowerCase()

    // The same month reaches us from home and from the vault mirror, and a
    // mirror of this machine's own file repeats every row.
    const times = seen.get(sample.sid)
    if (times?.has(sample.t)) continue
    if (times) times.add(sample.t)
    else seen.set(sample.sid, new Set([sample.t]))
    out.push(sample)
  }
  return out
}

/**
 * A Codex limit reading as the parser stores it on a session:
 * `[t, session%, sessionResetsAt, weekly%, weeklyResetsAt, cumulativeTokens]`.
 *
 * A tuple because a busy transcript carries hundreds and they sit in the parse
 * cache; the names live here instead of on every row.
 */
export type CodexLimitReadingBlock = [
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  number,
]

export function codexReadingsToSamplesBlock(
  baseSid: string,
  model: string | null,
  readings: CodexLimitReadingBlock[],
): LimitSampleBlock[] {
  return readings.map(([t, session, sessionResetsAt, weekly, weeklyResetsAt, tokens]) => ({
    t,
    sid: baseSid,
    session,
    sessionResetsAt,
    weekly,
    weeklyResetsAt,
    spend: tokens,
    model,
  }))
}

/**
 * Read one Codex `token_count` event's `rate_limits` into the two meters.
 *
 * Which slot is which is decided by window length, not by `primary` /
 * `secondary`: a plan with no short window reports the weekly one as primary.
 * Other limit families (`limit_id: "premium"`) meter something else entirely
 * and are skipped.
 */
export function readCodexRateLimitsBlock(raw: unknown): {
  session: number | null
  sessionResetsAt: number | null
  weekly: number | null
  weeklyResetsAt: number | null
} | null {
  if (!raw || typeof raw !== 'object') return null
  const limits = raw as Record<string, unknown>
  if (limits.limit_id != null && limits.limit_id !== 'codex') return null

  const result = {
    session: null as number | null,
    sessionResetsAt: null as number | null,
    weekly: null as number | null,
    weeklyResetsAt: null as number | null,
  }
  let any = false
  for (const slot of [limits.primary, limits.secondary]) {
    if (!slot || typeof slot !== 'object') continue
    const window = slot as Record<string, unknown>
    const used = numberOrNullBlock(window.used_percent)
    if (used == null) continue
    const minutes = numberOrNullBlock(window.window_minutes)
    const resetsAt = numberOrNullBlock(window.resets_at)
    if (minutes != null && minutes > 24 * 60) {
      result.weekly = used
      result.weeklyResetsAt = resetsAt
    } else {
      result.session = used
      result.sessionResetsAt = resetsAt
    }
    any = true
  }
  return any ? result : null
}
