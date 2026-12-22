import { inStudy, type Claim, type Interview, type Passage, type Theme } from './interviewsBlock'

// Who stands behind what. Everything here is counted from the marked passages each time it is
// shown; no total is ever stored, so taking one person out changes every number at once.
//
// People are counted, not passages: one person saying a thing nine times is one person.

export interface Standing {
  /** Agreed passages of people still in the study. */
  passages: Passage[]
  says: string[]
  opposite: string[]
  /** How many people are in the study. */
  of: number
}

export function standingOf(theme: string, passages: Passage[], people: Interview[]): Standing {
  const inside = new Set(people.filter(inStudy).map(person => person.id))
  const mine = passages.filter(passage => passage.theme === theme && passage.state === 'agreed' && inside.has(passage.interview))
  // Someone who says both is counted as saying it: the reverse was a qualification of it.
  const says = [...new Set(mine.filter(passage => passage.stance === 'says').map(passage => passage.interview))]
  const opposite = [...new Set(mine.filter(passage => passage.stance === 'opposite').map(passage => passage.interview))].filter(id => !says.includes(id))
  return { passages: mine, says, opposite, of: inside.size }
}

// ── Sentences ──

export interface Sentence { text: string; paragraph: number }

/** The sentences of a chapter, without its headings. */
export function sentencesOf(body: string): Sentence[] {
  const out: Sentence[] = []
  body.split(/\n\s*\n/).map(part => part.trim()).filter(part => part && !/^#{1,6}\s/.test(part)).forEach((part, paragraph) => {
    const flat = part.replace(/\s*\n\s*/g, ' ')
    for (const piece of flat.match(/[^.!?]+(?:[.!?]+(?![\s”"’)]*[a-z])[”"’)]*|[.!?]+|$)/g) ?? []) if (piece.trim()) out.push({ text: piece.trim(), paragraph })
  })
  // An abbreviation or a full stop inside a quotation leaves a scrap; it belongs to the sentence before.
  return out.reduce<Sentence[]>((list, sentence) => {
    const last = list[list.length - 1]
    if (last && last.paragraph === sentence.paragraph && !/^[“"'‘(]?[A-Z0-9]/.test(sentence.text)) last.text += ` ${sentence.text}`
    else list.push({ ...sentence })
    return list
  }, [])
}

const words = (text: string) => text.toLowerCase().replace(/[“”"‘’']/g, '').match(/[\p{L}\p{N}]+/gu) ?? []

/** The theme said to stand behind a sentence. A reworded sentence keeps it while most of its words are the same. */
export function claimFor(sentence: string, chapter: string, claims: Claim[]): Claim | null {
  const mine = claims.filter(claim => claim.chapter === chapter)
  const exact = mine.filter(claim => claim.sentence === sentence)
  if (exact.length > 0) return exact[exact.length - 1]
  const here = new Set(words(sentence))
  let best: { claim: Claim; share: number } | null = null
  for (const claim of mine) {
    const there = new Set(words(claim.sentence))
    const both = [...there].filter(word => here.has(word)).length
    const share = both / Math.max(1, here.size + there.size - both)
    if (share >= 0.5 && (!best || share > best.share)) best = { claim, share }
  }
  return best?.claim ?? null
}

// ── Whether a sentence says more than the evidence ──

/** Words for how many, strongest first, and the least share of people each is true for. */
const QUANTITIES: Array<{ word: string; test: RegExp; from: number }> = [
  { word: 'All', test: /\b(?:all|every|everyone|everybody)\b/i, from: 1 },
  { word: 'Almost all', test: /\b(?:almost|nearly|virtually) (?:all|every\w*)\b/i, from: 0.85 },
  { word: 'Most', test: /\b(?:most|the majority|a majority)\b/i, from: 0.55 },
  { word: 'About half', test: /\b(?:about|around|roughly|nearly|almost)? ?half\b/i, from: 0.42 },
  { word: 'Many', test: /\bmany\b/i, from: 0.3 },
  { word: 'Some', test: /\b(?:some|several|a number)\b/i, from: 0.1 },
]

/** The word in the sentence that claims more than its people do, and one that would be true. Null when nothing does. */
export function overclaimOf(sentence: string, standing: Standing): { word: string; truer: string } | null {
  if (standing.of === 0) return null
  const share = standing.says.length / standing.of
  // "Almost all" holds an "all": the longer phrase is the one meant.
  const said = [QUANTITIES[1], QUANTITIES[0], ...QUANTITIES.slice(2)].map(quantity => ({ quantity, found: quantity.test.exec(sentence) })).find(entry => entry.found)
  if (!said?.found || share >= said.quantity.from) return null
  const truer = QUANTITIES.find(quantity => share >= quantity.from)?.word ?? (standing.says.length === 1 ? 'One' : standing.says.length === 0 ? 'Nobody yet' : 'A few')
  return { word: said.found[0].trim(), truer }
}

// ── Whose words are in a sentence ──

const plain = (text: string) => words(text).join(' ')

/** The people whose own words are quoted in a sentence, found by looking the quotation up in every transcript. */
export function quotedIn(sentence: string, people: Interview[]): Interview[] {
  const quotes = [...sentence.matchAll(/[“"]([^”"]{6,})[”"]/g)].map(match => plain(match[1])).filter(quote => quote.split(' ').length >= 3)
  if (quotes.length === 0) return []
  return people.filter(person => { const said = ` ${plain(person.body)} `; return quotes.some(quote => said.includes(` ${quote} `)) })
}

// ── What is worth a second look ──

export type Notice =
  | { kind: 'overclaim'; chapter: string; sentence: string; word: string; truer: string; says: number; of: number }
  | { kind: 'unheard'; theme: Theme; people: number }
  | { kind: 'withdrawn'; person: Interview; themes: number; sentences: number }

export function noticesOf({ people, themes, passages, chapters, claims }: {
  people: Interview[]; themes: Theme[]; passages: Passage[]; chapters: Array<{ id: string; body: string }>; claims: Claim[]
}): Notice[] {
  const out: Notice[] = []
  const claimed = new Set<string>()
  const all = chapters.flatMap(chapter => sentencesOf(chapter.body).map(sentence => ({ chapter: chapter.id, text: sentence.text })))
  for (const person of people.filter(entry => entry.consent === 'withdrawn')) {
    out.push({
      kind: 'withdrawn', person,
      themes: new Set(passages.filter(passage => passage.interview === person.id && passage.state === 'agreed').map(passage => passage.theme)).size,
      sentences: all.filter(sentence => quotedIn(sentence.text, [person]).length > 0).length,
    })
  }
  for (const sentence of all) {
    const claim = claimFor(sentence.text, sentence.chapter, claims)
    if (!claim) continue
    claimed.add(claim.theme)
    const standing = standingOf(claim.theme, passages, people)
    const over = overclaimOf(sentence.text, standing)
    if (over) out.push({ kind: 'overclaim', chapter: sentence.chapter, sentence: sentence.text, ...over, says: standing.says.length, of: standing.of })
  }
  // People who say the reverse of a theme the chapter leans on. Two or more: one is an exception, two are a finding.
  for (const theme of themes.filter(entry => claimed.has(entry.id))) {
    const { opposite } = standingOf(theme.id, passages, people)
    if (opposite.length >= 2) out.push({ kind: 'unheard', theme, people: opposite.length })
  }
  return out
}
