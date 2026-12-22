import { formatTabDayBlock } from '@/components/kit'
import type { Person, Request, Voice } from './askedBlock'

// What the pages work out from the lines: who asked, who still has to be told, and what to say.

export const inUse = (voice: Voice) => !voice.dismissed
export const asksFor = (request: string, voices: Voice[]) => voices.filter(voice => voice.request === request && inUse(voice)).sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))
export const toFile = (voices: Voice[]) => voices.filter(voice => !voice.request && inUse(voice)).sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))

/** One person who asks four times is one person. The first time they asked is the one that is answered. */
export function askersOf(request: string, voices: Voice[]): Voice[] {
  const first = new Map<string, Voice>()
  for (const voice of asksFor(request, voices).reverse()) {
    const who = voice.person || voice.from
    const held = first.get(who)
    if (!held) first.set(who, voice)
  }
  return [...first.values()]
}

/** Whoever left over it comes first; then whoever has waited longest. */
export function toldAndNot(request: string, voices: Voice[], people: Person[]) {
  const left = (voice: Voice) => Boolean(people.find(person => person.id === voice.person)?.left)
  const askers = askersOf(request, voices)
  const waiting = askers.filter(voice => !voice.told).sort((a, b) => Number(left(b)) - Number(left(a)) || (a.day ?? '').localeCompare(b.day ?? ''))
  return { waiting, told: askers.filter(voice => voice.told) }
}

/** What shipped last, first; among those, anything somebody still waits to hear about. */
export function shippedOf(requests: Request[], voices: Voice[], people: Person[]) {
  return requests
    .filter(request => request.state === 'shipped')
    .map(request => ({ request, ...toldAndNot(request.id, voices, people) }))
    .filter(({ waiting, told }) => waiting.length + told.length > 0)
    .sort((a, b) => (b.request.shipped ?? '').localeCompare(a.request.shipped ?? ''))
}

/** How many asked in each of the last twelve months, oldest first. */
export function monthsOf(asks: Voice[], today: string): Array<{ month: string; count: number }> {
  const [year, month] = today.split('-').map(Number)
  return Array.from({ length: 12 }, (_, at) => {
    const date = new Date(Date.UTC(year, month - 12 + at, 1))
    const key = date.toISOString().slice(0, 7)
    return { month: key, count: asks.filter(voice => voice.day?.startsWith(key)).length }
  })
}

export const describing = (asks: Voice[]) => asks.filter(voice => voice.part)

/** "Five of six describe no-shows", or nothing when that is not worth saying. */
export function underneathOf(request: Request, voices: Voice[]): string {
  const asks = asksFor(request.id, voices)
  const some = describing(asks).length
  return request.underneath && some > 0 ? `${some} of ${asks.length} describe ${request.underneath}` : ''
}

const firstName = (name: string) => name.trim().split(/\s+/)[0]

/**
 * What to write back, from what the tab knows for certain: when they asked, how, and that it is
 * there now. The person makes it theirs. It never claims anything about the thing itself.
 */
export function replyFor(voice: Voice, name: string, request: Request): string {
  if (voice.reply) return voice.reply
  const how = voice.source === 'call' ? 'you told me about this on the phone' : voice.source === 'issue' ? 'you opened an issue about this' : 'you wrote to me about this'
  const when = voice.day ? `On ${formatTabDayBlock(voice.day)} ${how}` : how.charAt(0).toUpperCase() + how.slice(1)
  return `Hi ${firstName(name)},\n\n${when}: “${voice.quote.trim()}”\n\n${request.title} went live${request.shipped ? ` on ${formatTabDayBlock(request.shipped)}` : ''}. Tell me if it does not do what you needed.`
}

const WORD = /[\p{L}\p{N}]{3,}/gu
const COMMON = new Set('the and for you your our can could would have has had with from that this they them are was were but not any all one two there when ask need want only able show say time new what who how get got just like into out about please thanks hello app gym members member'.split(' '))
const stem = (word: string) => word.replace(/(ing|ed|es|s)$/, '')
const wordsOf = (text: string) => new Set((text.toLowerCase().match(WORD) ?? []).filter(word => !COMMON.has(word)).map(stem))

/** The request its words are nearest to, judged by what everybody else who asked for it wrote. */
export function nearest(text: string, requests: Request[], voices: Voice[]): Request | null {
  const said = wordsOf(text)
  // A word that is in every request tells nothing; one that is in a single request tells most.
  const held = requests.map(request => ({ request, title: wordsOf(request.title), words: wordsOf([request.title, ...asksFor(request.id, voices).map(voice => voice.quote)].join(' ')) }))
  const weight = (word: string) => 1 / Math.max(1, held.filter(entry => entry.words.has(word)).length)
  const scored = held.map(({ request, title, words }) => ({
    request,
    shared: [...said].filter(word => words.has(word)).length,
    score: [...said].reduce((sum, word) => sum + (title.has(word) ? 2 * weight(word) : words.has(word) ? weight(word) : 0), 0),
  })).sort((a, b) => b.score - a.score)
  // One word in common is a coincidence, and two requests as near as each other are no answer.
  return scored[0] && scored[0].shared >= 2 && scored[0].score > (scored[1]?.score ?? 0) * 1.2 ? scored[0].request : null
}
