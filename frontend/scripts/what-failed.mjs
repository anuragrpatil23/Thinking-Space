// What a failed check says, short: the failure itself, once, without colours, stack traces and the page
// a test had drawn. Whoever reads it is usually an AI, and pays for every line. The whole of it is kept in a file.

// eslint-disable-next-line no-control-regex -- the colours of a terminal are control characters
const COLOURS = /\u001b\[[0-9;]*m/g
const NOISE = [/^\s*(❯|at )\s?/, /^[\s⎯]*$/, /^\s*\d*\s*\|/, /^\s*✓/, /^\s*(RUN|Start at|Duration|stdout|stderr)\b/, /^\s*<\/?[\w!]/, /^\s*[\w-]+="/, /^\s*\/?>$/]
const LONGEST = 300

/** At most `most` lines of it. */
export function whatFailed(text, most = 24) {
  const lines = text.replace(COLOURS, '').split('\n')
  // Vitest tells its failures under a heading of their own, after everything that passed.
  const from = lines.findIndex((line) => /Failed (Tests|Suites) \d+/.test(line))
  const seen = new Set()
  const kept = (from >= 0 ? lines.slice(from + 1) : lines)
    .filter((line) => !NOISE.some((noise) => noise.test(line)))
    .filter((line) => { const own = line.trim(); if (seen.has(own)) return false; seen.add(own); return true })
    .map((line) => (line.length > LONGEST ? `${line.slice(0, LONGEST)} …` : line))
  // Of a run of tests the beginning says what broke; of a list the end does as often as not.
  return kept.length > most ? [...kept.slice(0, most), `… ${kept.length - most} more lines`] : kept
}
