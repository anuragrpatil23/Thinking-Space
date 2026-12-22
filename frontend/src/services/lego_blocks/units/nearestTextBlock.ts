// Which of a few things a text is about, judged by the words it shares with what is already filed
// under each. A guess for the person to accept or change, made without any AI; it says nothing
// when it is not clear.

export interface NearestTextChoiceBlock {
  id: string
  title: string
  /** What is already under it: earlier requests, questions, notes. The more there is, the better the guess. */
  texts: readonly string[]
}

const WORD = /[\p{L}\p{N}]{3,}/gu
const COMMON = new Set('the and for you your our can could would have has had with from that this they them are was were but not any all one two there when ask need want only able show say time new what who how get got just like into out about please thanks hello each every find give let its their then than which where some show use using'.split(' '))
const stem = (word: string) => word.replace(/(ing|ed|es|s)$/, '')
const wordsOf = (text: string) => new Set((text.toLowerCase().match(WORD) ?? []).filter(word => !COMMON.has(word)).map(stem))

/** The id of the choice `text` is nearest to, or null when none is clearly nearer than the rest. */
export function nearestTextBlock(text: string, choices: readonly NearestTextChoiceBlock[]): string | null {
  const said = wordsOf(text)
  const held = choices.map(({ id, title, texts }) => ({ id, title: wordsOf(title), words: wordsOf([title, ...texts].join(' ')) }))
  // A word that is under every choice tells nothing; one that is under a single choice tells most.
  const weight = (word: string) => 1 / Math.max(1, held.filter(entry => entry.words.has(word)).length)
  const scored = held.map(({ id, title, words }) => ({
    id,
    shared: [...said].filter(word => words.has(word)).length,
    score: [...said].reduce((sum, word) => sum + (title.has(word) ? 2 * weight(word) : words.has(word) ? weight(word) : 0), 0),
  })).sort((a, b) => b.score - a.score)
  // One word in common is a coincidence, and two choices as near as each other are no answer.
  return scored[0] && scored[0].shared >= 2 && scored[0].score > (scored[1]?.score ?? 0) * 1.2 ? scored[0].id : null
}
