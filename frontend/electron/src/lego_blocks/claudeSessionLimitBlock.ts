// Whether a usage limit stopped a Claude Code session in the middle of its
// work, and when that limit resets. Read from the end of the session's own
// transcript, in main; a page is given the time and nothing else.
//
// Claude Code writes two things there: a note to wrap up when the limit is
// near its end, and the refusal itself, which names the time it resets.

import * as fs from 'fs/promises';

const TAIL = 2 * 1024 * 1024;
const REFUSAL = /hit your (?:5-hour|session|weekly) limit\b.*?resets (?:([A-Z][a-z]{2}) (\d{1,2}) at )?(\d{1,2})(?::(\d\d))?(am|pm) \(([\w/+-]+)\)/;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

type Entry = Record<string, unknown>;

/** The first moment after `at` that is this time, on this day when one is named, in that zone; null when it cannot be read. */
export function limitResetInBlock(text: string, at: number): number | null {
  const found = REFUSAL.exec(text);
  if (!found) return null;
  const [, month, day, hour, minute, half, zone] = found;
  let clock: Intl.DateTimeFormat;
  try { clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); } catch { return null; }
  const read = (time: number) => Object.fromEntries(clock.formatToParts(time).map(({ type, value }) => [type, value]));
  // The refusal can come a moment after the time it names.
  const from = Math.floor((at - 2 * MINUTE) / MINUTE) * MINUTE;
  const now = read(from);
  const wanted = (Number(hour) % 12 + (half === 'pm' ? 12 : 0)) * 60 + Number(minute ?? 0);
  const first = from + ((wanted - Number(now.hour) * 60 - Number(now.minute) + 1440) % 1440) * MINUTE;
  if (!month) return first;
  for (let time = first; time < first + 8 * DAY; time += DAY) {
    const { month: isMonth, day: isDay } = read(time);
    if (isMonth === month && isDay === day) return time;
  }
  return null;
}

const partsOf = (entry: Entry): Entry[] => {
  const content = (entry.message as Entry | undefined)?.content;
  return typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content.filter((part): part is Entry => typeof part === 'object' && part !== null) : [];
};

/**
 * When the limit resets that cut this session's work off, or null when it was
 * not cut off, or has gone on since. One that had finished and was then only
 * told something at the limit was not cut off. `full` says when a limit that is
 * used up at that moment resets: a session that wraps up in time is not refused.
 */
export function limitStopBlock(entries: readonly Entry[], full: (at: number) => number | null = () => null): number | null {
  let resets: number | null = null;
  let isWorking = false;
  for (const entry of entries) {
    const at = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : NaN;
    if (entry.isSidechain || Number.isNaN(at)) continue;
    const parts = partsOf(entry);
    if (entry.type === 'system' && entry.subtype === 'turn_duration') isWorking = false;
    else if (entry.type === 'user') {
      const origin = (entry.origin as Entry | undefined)?.kind;
      if (entry.usageLimitNote === 'wrap_up') resets = full(at);
      else if (!parts.some(part => part.type === 'tool_result') && (origin === 'human' || origin === 'peer' || (!origin && !entry.isMeta))) {
        isWorking = true;
        if (origin !== 'peer') resets = null;
      }
    } else if (entry.type === 'assistant') {
      if (entry.isApiErrorMessage) {
        if (entry.error === 'rate_limit' && (isWorking || resets !== null)) resets = limitResetInBlock(parts.map(part => part.text ?? '').join(' '), at);
      } else {
        isWorking ||= parts.some(part => part.type === 'tool_use');
        if (resets !== null && at > resets) resets = null;
      }
    }
  }
  return resets;
}

/** The latest reset among the limits that are used up, in the record the status line keeps. */
export function fullLimitBlock(text: string, at: number): number | null {
  try {
    const { rate_limits: limits } = JSON.parse(text) as { rate_limits?: Record<string, { used_percentage?: unknown; resets_at?: unknown } | null> };
    const ends = Object.values(limits ?? {}).flatMap(limit => (limit && Number(limit.used_percentage) >= 99 && Number(limit.resets_at) * 1000 > at ? [Number(limit.resets_at) * 1000] : []));
    return ends.length > 0 ? Math.max(...ends) : null;
  } catch { return null; }
}

/** Reads transcripts, each again only when it has changed. */
export function createClaudeSessionLimitBlock(limitsFile: string) {
  const known = new Map<string, { size: number; resets: number | null }>();
  return async (transcript: string): Promise<number | null> => {
    const handle = await fs.open(transcript, 'r').catch(() => null);
    if (!handle) return null;
    try {
      const { size } = await handle.stat();
      const before = known.get(transcript);
      if (before?.size === size) return before.resets;
      const buffer = Buffer.alloc(Math.min(size, TAIL));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
      const text = buffer.toString('utf8', 0, bytesRead);
      // Most sessions never met a limit: nothing is parsed for them.
      const isMet = text.includes('"rate_limit"') || text.includes('"wrap_up"');
      const limits = isMet ? await fs.readFile(limitsFile, 'utf8').catch(() => '') : '';
      const resets = !isMet ? null : limitStopBlock(text.split('\n').flatMap((line): Entry[] => {
        try { const entry: unknown = JSON.parse(line); return entry && typeof entry === 'object' ? [entry as Entry] : []; } catch { return []; }
      }), at => fullLimitBlock(limits, at));
      known.set(transcript, { size, resets });
      return resets;
    } catch { return null; } finally { await handle.close(); }
  };
}
