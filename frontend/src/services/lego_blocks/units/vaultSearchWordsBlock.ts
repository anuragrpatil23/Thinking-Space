// What was typed, read the way a person means it: accents and quotes do not count, a date can be
// written out, and a word that is in no note may be a misspelling of one that is.

const MARKS = /[\u0300-\u036f]/g

/** Lower case and without accents, so that "creme" and "crème" are one word. Both sides of a comparison go through it. */
export function foldSearchTextBlock(text: string): string {
  const lower = text.toLowerCase()
  // Nearly every name is plain letters, and there are tens of thousands of them.
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7f]*$/.test(lower) ? lower : lower.normalize('NFD').replace(MARKS, '').normalize('NFC')
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthOf = (word: string): number => (word.length < 3 ? 0 : MONTHS.findIndex(month => month.startsWith(word)) + 1)

/** "march 14 2026", "14 mar 2026" and "march 14" as a dated note has them in its name; null when no day is named. */
export function writtenDateBlock(tokens: readonly string[]): string[] | null {
  for (let at = 0; at < tokens.length - 1; at++) {
    const [one, two] = [tokens[at], tokens[at + 1]]
    const month = monthOf(one) || monthOf(two)
    const day = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(monthOf(one) ? two : one)?.[1]
    if (!month || !day || Number(day) < 1 || Number(day) > 31) continue
    const year = /^\d{4}$/.test(tokens[at + 2] ?? '') ? `${tokens[at + 2]}-` : ''
    return [...tokens.slice(0, at), `${year}${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`, ...tokens.slice(at + (year ? 3 : 2))]
  }
  return null
}

/** Letters to add, drop, change or swap to get from one word to the other; anything above `most` is `most + 1`. */
function stepsBetween(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1
  let before: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > most) return most + 1
    before = last
    last = row
  }
  return last[b.length]
}

/** The word nearest to a misspelled one, the more common of two as near; null when none is near. The first letter is taken to be right. */
export function nearestSearchWordBlock(word: string, known: ReadonlyMap<string, number>): string | null {
  if (word.length < 4 || /\d/.test(word)) return null
  const most = word.length < 7 ? 1 : 2
  let best: { word: string; steps: number; count: number } | null = null
  for (const [other, count] of known) {
    if (other[0] !== word[0]) continue
    const steps = stepsBetween(word, other, best?.steps ?? most)
    if (steps <= most && (!best || steps < best.steps || (steps === best.steps && count > best.count))) best = { word: other, steps, count }
  }
  return best?.word ?? null
}
