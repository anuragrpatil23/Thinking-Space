// When a schedule is due, as pure functions of the schedule and the clock.
// Times are the Mac's own (its time zone now), like launchd's
// StartCalendarInterval is meant to be. Rules: docs/reference/blocks/schedules.md

// launchd weekdays: 0 or 7 = Sunday, 1..6 = Mon..Sat. JS getDay(): 0 = Sunday.
function isOnWeekday(day, weekday) {
  return day.getDay() === (weekday === 7 ? 0 : weekday);
}

function dayAt(now, dayOffset, { hour, minute }) {
  const at = new Date(now);
  at.setHours(0, 0, 0, 0);
  at.setDate(at.getDate() + dayOffset);
  at.setHours(hour, minute, 0, 0);
  return at;
}

/** The latest time of a calendar schedule at or before `now`, up to a week back. */
export function computeMostRecentScheduledTime(spec, now = new Date()) {
  if (spec.schedule?.kind !== 'calendar') return null;
  for (let dayOffset = 0; dayOffset >= -7; dayOffset--) {
    const due = spec.schedule.entries
      .map((entry) => ({ entry, at: dayAt(now, dayOffset, entry) }))
      .filter(({ entry, at }) => typeof entry.weekday !== 'number' || isOnWeekday(at, entry.weekday))
      .map(({ at }) => at.getTime())
      .filter((at) => at <= now.getTime());
    if (due.length) return new Date(Math.max(...due));
  }
  return null;
}

/**
 * When the window that is open at `now` ends, or null when none is open. A
 * window that ends at or before its start time ends on the next day.
 */
export function openWindowEnd(spec, now = new Date()) {
  const { start, stop, weekdays } = spec.schedule;
  for (const dayOffset of [0, -1]) {
    const from = dayAt(now, dayOffset, start);
    if (weekdays?.length && !weekdays.some((d) => isOnWeekday(from, d))) continue;
    let to = dayAt(now, dayOffset, stop);
    if (to <= from) to = dayAt(now, dayOffset + 1, stop);
    if (from <= now && now < to) return to;
  }
  return null;
}

/** The next time the clock shows the window's end, whatever the day. */
export function nextWindowStop(spec, now = new Date()) {
  const today = dayAt(now, 0, spec.schedule.stop);
  return today > now ? today : dayAt(now, 1, spec.schedule.stop);
}
