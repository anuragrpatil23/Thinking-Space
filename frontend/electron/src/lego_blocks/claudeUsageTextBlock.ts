/**
 * Reads the plan meters out of Claude Code's `/usage` text.
 *
 * `claude -p "/usage"` is how a person who never opens a terminal still gets
 * their numbers: Claude Code fetches them with its own login and prints them,
 * and the desktop app ships a copy of Claude Code that does the same. The cost
 * is that the answer is prose written for people, not a schema:
 *
 *   Current session: 17% used · 2h 57m of 5h · resets Dec 18 at 8am (Asia/Calcutta)
 *   Current week (all models): 57% used · day 6 of 7 · resets Dec 20 at 12:30am (Asia/Calcutta)
 *   Current week (Fable): 26% used · resets Dec 20 at 12:30am (Asia/Calcutta)
 *
 * So the parse is narrow on purpose: a line it does not recognise yields
 * nothing rather than a guess, and the caller logs the miss. A wording change
 * in a Claude Code release should show up as "no reading", never as a wrong one.
 *
 * Pure: no I/O. The clock comes in as an argument so tests can pin it.
 * Kept free of any `electron` import so tests can load it directly.
 */

export interface ClaudeUsageTextWindowBlock {
  usedPercent: number;
  /** Epoch seconds, or null when the reset phrase was not understood. */
  resetsAt: number | null;
}

export interface ClaudeUsageTextReadingBlock {
  session: ClaudeUsageTextWindowBlock | null;
  weekly: ClaudeUsageTextWindowBlock | null;
}

const MONTHS_BLOCK = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "Current session: 17% used · …". The weekly line must be the all-models one:
// a per-model line ("Current week (Fable)") is a different meter.
const SESSION_LINE_BLOCK = /^\s*Current session:\s*(\d+(?:\.\d+)?)%\s*used(.*)$/im;
const WEEKLY_LINE_BLOCK = /^\s*Current week(?:\s*\(all models\))?:\s*(\d+(?:\.\d+)?)%\s*used(.*)$/im;

// "resets Dec 18 at 8am (Asia/Calcutta)", "resets Dec 20 at 12:30am (…)",
// "resets 8am (…)" when the reset is today.
const RESET_BLOCK =
  /resets\s+(?:([A-Za-z]{3})[a-z]*\s+(\d{1,2})\s+at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*(?:\(([^)]+)\))?/i;

const LONGEST_WINDOW_MS_BLOCK = 8 * 24 * 3600 * 1000;

interface WallTimeBlock {
  year: number;
  month: number; // 0-based
  day: number;
  hour: number;
  minute: number;
}

/** Wall-clock fields of an instant in a zone; null for a zone Intl rejects. */
function wallTimeInZoneBlock(ms: number, timeZone: string | undefined): WallTimeBlock | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(new Date(ms));
    const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
    return {
      year: get('year'),
      month: get('month') - 1,
      day: get('day'),
      hour: get('hour') % 24,
      minute: get('minute'),
    };
  } catch {
    return null;
  }
}

/** Epoch ms of a wall-clock time in a zone (two passes settle a DST edge). */
function zonedToEpochMsBlock(wall: WallTimeBlock, timeZone: string | undefined): number | null {
  const target = Date.UTC(wall.year, wall.month, wall.day, wall.hour, wall.minute);
  let guess = target;
  for (let i = 0; i < 2; i += 1) {
    const seen = wallTimeInZoneBlock(guess, timeZone);
    if (!seen) return null;
    const seenAsUtc = Date.UTC(seen.year, seen.month, seen.day, seen.hour, seen.minute);
    guess += target - seenAsUtc;
  }
  return guess;
}

/**
 * The reset instant, epoch seconds. The text has no year, and a bare time has
 * no date; a reset is always ahead of now, so the first candidate that is not
 * in the past wins.
 */
export function parseClaudeResetPhraseBlock(rest: string, nowMs: number): number | null {
  const match = RESET_BLOCK.exec(rest);
  if (!match) return null;
  const [, monthName, dayText, hourText, minuteText, meridiem, zoneText] = match;
  const timeZone = zoneText?.trim() || undefined;

  let hour = Number(hourText) % 12;
  if (meridiem.toLowerCase() === 'pm') hour += 12;
  const minute = minuteText ? Number(minuteText) : 0;

  const today = wallTimeInZoneBlock(nowMs, timeZone);
  if (!today) return null;

  const candidates: WallTimeBlock[] = [];
  if (monthName) {
    const month = MONTHS_BLOCK.indexOf(monthName.toLowerCase());
    if (month < 0) return null;
    const day = Number(dayText);
    for (const year of [today.year, today.year + 1]) candidates.push({ year, month, day, hour, minute });
  } else {
    candidates.push({ ...today, hour, minute });
    const tomorrow = wallTimeInZoneBlock(nowMs + 24 * 3600 * 1000, timeZone);
    if (tomorrow) candidates.push({ ...tomorrow, hour, minute });
  }

  // A minute of slack: the text is rounded to the minute and may be read just
  // after the reset it names.
  const times = candidates.map((wall) => zonedToEpochMsBlock(wall, timeZone)).filter((ms) => ms != null);
  const next = times.find((ms) => ms >= nowMs - 60_000);
  if (next === undefined) return null;
  // No window is longer than a week. A date some minutes past is of an answer from before the reset, not of
  // next year: said as it is, whoever reads it drops the figure, which would else stand as the new window's.
  const isNextYears = next - nowMs > LONGEST_WINDOW_MS_BLOCK && times[0] < nowMs && nowMs - times[0] < LONGEST_WINDOW_MS_BLOCK;
  return Math.round((isNextYears ? times[0] : next) / 1000);
}

function windowFromLineBlock(pattern: RegExp, text: string, nowMs: number): ClaudeUsageTextWindowBlock | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const usedPercent = Number(match[1]);
  if (!Number.isFinite(usedPercent)) return null;
  return { usedPercent, resetsAt: parseClaudeResetPhraseBlock(match[2] ?? '', nowMs) };
}

/** Both meters, or null when the text holds neither (logged out, API key, new wording). */
export function parseClaudeUsageTextBlock(text: string, nowMs: number): ClaudeUsageTextReadingBlock | null {
  const session = windowFromLineBlock(SESSION_LINE_BLOCK, text, nowMs);
  const weekly = windowFromLineBlock(WEEKLY_LINE_BLOCK, text, nowMs);
  if (!session && !weekly) return null;
  return { session, weekly };
}
