// Which one is best, and why. It knows nothing of laptops: WISHES says what counts.
//
// Each figure is measured against the average of them all, so that 10% cheaper counts as much as
// 10% lighter, and a small difference stays small. (Points from the worst to the best would make
// $10 between two things as much as $1,000.) A thing that lacks a figure is not ranked: a guess
// for it would decide the order.

export interface Wish<T> {
  key: string
  /** "Price": a heading, and in small letters what a thing lacks. */
  label: string
  valueOf: (thing: T) => number | null
  best: 'lowest' | 'highest'
  /** A thing with less, and with more of it, than another: "cheaper", "dearer". */
  less: string
  more: string
  /** The figure as it is read, and a difference of it: "$1,099". */
  inWords: (value: number) => string
}

export interface Ranking<T> {
  /** Best first. */
  ranked: T[]
  lacking: T[]
}

/** `secondCounts`: how much the second wish counts, 0 to 100; the first has the rest. */
export function rankThings<T>(things: readonly T[], wishes: [Wish<T>, Wish<T>], secondCounts: number): Ranking<T> {
  const ranked = things.filter(thing => lacksOf(thing, wishes).length === 0)
  const scores = wishes.map(({ valueOf, best }) => {
    const average = ranked.reduce((sum, thing) => sum + valueOf(thing)!, 0) / ranked.length
    return (thing: T) => (average === 0 ? 0 : (valueOf(thing)! / average) * (best === 'lowest' ? -1 : 1))
  })
  const total = (thing: T, second: number) => scores[0](thing) * (100 - second) + scores[1](thing) * second
  return {
    // With the slider at an end, two that are equal there are told apart by the other wish.
    ranked: ranked.sort((a, b) => total(b, secondCounts) - total(a, secondCounts) || total(b, 50) - total(a, 50)),
    lacking: things.filter(thing => lacksOf(thing, wishes).length > 0),
  }
}

/** What a thing still needs before it can be ranked: ["price"]. */
export const lacksOf = <T>(thing: T, wishes: readonly Wish<T>[]) => wishes.filter(wish => wish.valueOf(thing) === null).map(wish => wish.label.toLowerCase())

/** One against another, what speaks for it first: "$90 cheaper, but 0.4 kg heavier than Slate 14". */
export function comparedWith<T extends { title: string }>(thing: T, other: T, wishes: readonly Wish<T>[]): string {
  const said = { good: [] as string[], bad: [] as string[] }
  for (const { valueOf, best, less, more, inWords } of wishes) {
    const [mine, others] = [valueOf(thing), valueOf(other)]
    if (mine === null || others === null || inWords(mine) === inWords(others)) continue
    const isBetter = mine < others === (best === 'lowest')
    said[isBetter ? 'good' : 'bad'].push(`${inWords(Math.abs(mine - others))} ${mine < others ? less : more}`)
  }
  const words = [said.good.join(' and '), said.bad.join(' and ')].filter(Boolean).join(', but ')
  return words ? `${words} than ${other.title}` : `the same ${wishes.map(wish => wish.label.toLowerCase()).join(' and ')} as ${other.title}`
}
