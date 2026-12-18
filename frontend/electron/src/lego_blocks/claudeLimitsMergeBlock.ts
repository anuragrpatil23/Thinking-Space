/**
 * Which of several Claude status-line payloads to believe, window by window.
 *
 * Every open Claude Code session repaints its status line, and every repaint
 * rewrites the one bridge file. An idle session repaints with the figures it
 * last heard, which can be a day old: its weekly percent far below the live one,
 * its five-hour window gone because that window has since reset. Last writer
 * wins, so the card showed whichever window happened to repaint last — an empty
 * session meter and a weekly figure half the true one.
 *
 * So for each window, across every payload: the latest reset time that has
 * not passed wins (a later window is a newer one), and within one window the
 * payload whose session last spoke to Claude — its transcript last written —
 * because that session heard the figure most recently. Not simply the highest
 * percent: the provider has wiped a weekly meter early without moving its reset
 * (2026-10-21, 66% to 0%), and the highest would then hold the old figure for
 * days. The highest percent only breaks a tie, or decides when no transcript
 * time is known, since usage inside one window otherwise only goes up.
 */

export interface ClaudeLimitWindowBlock {
  usedPercent: number;
  /** Epoch seconds, or null when the payload omits it. */
  resetsAt: number | null;
}

/** One status-line payload, and when its session last spoke (epoch ms, or null). */
export interface ClaudeLimitPayloadBlock {
  payload: unknown;
  spokeAtMs: number | null;
}

export interface ClaudeLimitsMergedBlock {
  session: ClaudeLimitWindowBlock | null;
  weekly: ClaudeLimitWindowBlock | null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

interface CandidateBlock extends ClaudeLimitWindowBlock {
  spokeAtMs: number | null;
}

function windowOf(raw: unknown, spokeAtMs: number | null, nowMs: number): CandidateBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!isFiniteNumber(value.used_percentage)) return null;
  const resetsAt = isFiniteNumber(value.resets_at) ? value.resets_at : null;
  // A window that has already reset says nothing about the current one.
  if (resetsAt != null && resetsAt * 1000 <= nowMs) return null;
  return { usedPercent: value.used_percentage, resetsAt, spokeAtMs };
}

function newer(a: CandidateBlock | null, b: CandidateBlock | null): CandidateBlock | null {
  if (!a) return b;
  if (!b) return a;
  const ra = a.resetsAt ?? -Infinity;
  const rb = b.resetsAt ?? -Infinity;
  if (ra !== rb) return ra > rb ? a : b;
  if (a.spokeAtMs != null && b.spokeAtMs != null && a.spokeAtMs !== b.spokeAtMs) {
    return a.spokeAtMs > b.spokeAtMs ? a : b;
  }
  return b.usedPercent > a.usedPercent ? b : a;
}

function plain(window: CandidateBlock | null): ClaudeLimitWindowBlock | null {
  return window ? { usedPercent: window.usedPercent, resetsAt: window.resetsAt } : null;
}

/**
 * Payloads as the status line stores them: the windows under `rate_limits`,
 * or (an older hand-rolled script) at the top level.
 */
export function mergeClaudeLimitPayloadsBlock(
  payloads: ClaudeLimitPayloadBlock[],
  nowMs: number,
): ClaudeLimitsMergedBlock {
  let session: CandidateBlock | null = null;
  let weekly: CandidateBlock | null = null;
  for (const { payload, spokeAtMs } of payloads) {
    if (!payload || typeof payload !== 'object') continue;
    const parsed = payload as Record<string, unknown>;
    const limits = (parsed.rate_limits as Record<string, unknown> | undefined) ?? parsed;
    session = newer(session, windowOf(limits.five_hour, spokeAtMs, nowMs));
    weekly = newer(weekly, windowOf(limits.seven_day, spokeAtMs, nowMs));
  }
  return { session: plain(session), weekly: plain(weekly) };
}
