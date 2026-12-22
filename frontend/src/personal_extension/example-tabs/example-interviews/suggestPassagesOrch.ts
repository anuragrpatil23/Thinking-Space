import { askTabAiOrch, findTextPassageBlock } from '@/components/kit'
import { TAB, type Passage, type Theme } from './interviewsBlock'
import type { Turn } from './transcriptBlock'

// Looking for passages the person may have missed. The transcripts were given in confidence, so
// the question goes only to an AI on this Mac (`onlyOnThisMac`): with none there it fails and
// says so, and nothing is sent anywhere.
//
// A model makes things up, so nothing it says is shown as it said it: a passage counts only when
// its words are in the transcript, and what is kept is the transcript's own words.

export interface Proposal { theme: string; quote: string; near: number; stance: Passage['stance']; why: string }

const PIECE_CHARS = 6000

/** The transcript in pieces a small model can hold, cut between turns. */
export function piecesOf(turns: Turn[], limit = PIECE_CHARS): Turn[][] {
  const pieces: Turn[][] = []
  let size = Infinity
  for (const turn of turns) {
    if (size + turn.text.length > limit) { pieces.push([]); size = 0 }
    pieces[pieces.length - 1].push(turn)
    size += turn.text.length
  }
  return pieces
}

export function questionFor(piece: Turn[], themes: Theme[], examples: Passage[]): string {
  const list = themes.map((theme, at) => {
    const quotes = examples.filter(passage => passage.theme === theme.id && passage.state === 'agreed' && passage.stance === 'says').slice(-3).map(passage => `   for example: "${passage.quote.slice(0, 240)}"`)
    return [`${at + 1}. ${theme.title}. ${theme.about}`, ...quotes].join('\n')
  }).join('\n')
  const said = piece.map(turn => `${turn.asks ? 'Question' : 'Answer'}: ${turn.text}`).join('\n')
  return [
    'You are helping a researcher who has marked passages of interviews by theme. Find passages in the ANSWERS below that belong to one of the themes.',
    `THEMES\n${list}`,
    `INTERVIEW\n${said}`,
    'Reply with one line per passage and nothing else, in this form:\ntheme number | says or opposite | the exact words, copied from an answer | why, in under ten words',
    'Copy the words exactly. One or two sentences each. Use "opposite" when the person says the reverse of the theme. At most five lines. If nothing fits, reply NONE.',
  ].join('\n\n')
}

const loose = (text: string) => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s/g, ' ').toLowerCase()

/** The lines of an answer that name a real theme and words really in an answer of the piece. */
export function readProposals(answer: string, piece: Turn[], themes: Theme[]): Proposal[] {
  const out: Proposal[] = []
  for (const line of answer.split('\n')) {
    const parts = line.split('|').map(part => part.trim())
    if (parts.length < 3) continue
    const theme = themes[Number(/\d+/.exec(parts[0])?.[0]) - 1]
    const words = parts[2].replace(/^["“”']+|["“”']+$/g, '').trim()
    if (!theme || words.length < 12) continue
    for (const turn of piece) {
      if (turn.asks) continue
      const at = loose(turn.text).indexOf(loose(words))
      if (at < 0) continue
      out.push({ theme: theme.id, quote: turn.text.slice(at, at + words.length), near: turn.start + at, stance: /opposite/i.test(parts[1]) ? 'opposite' : 'says', why: (parts[3] ?? '').slice(0, 120) })
      break
    }
  }
  return out
}

/** What the person has already marked, turned down or been shown is not proposed again. */
export function newProposals(found: Proposal[], known: Passage[], body: string): Proposal[] {
  const taken = known.flatMap((passage) => {
    const place = findTextPassageBlock(body, passage.quote, passage.near ?? undefined)
    return place ? [{ ...place, theme: passage.theme }] : []
  })
  const out: Proposal[] = []
  for (const proposal of found) {
    const overlaps = (place: { start: number; end: number; theme: string }) => place.theme === proposal.theme && proposal.near < place.end && proposal.near + proposal.quote.length > place.start
    if (taken.some(overlaps)) continue
    taken.push({ start: proposal.near, end: proposal.near + proposal.quote.length, theme: proposal.theme })
    out.push(proposal)
  }
  return out
}

export async function suggestPassagesOrch({ body, turns, themes, passages, interview }: { body: string; turns: Turn[]; themes: Theme[]; passages: Passage[]; interview: string }): Promise<Proposal[]> {
  const found: Proposal[] = []
  for (const piece of piecesOf(turns)) {
    if (!piece.some(turn => !turn.asks)) continue
    const answer = await askTabAiOrch(questionFor(piece, themes, passages.filter(passage => passage.interview !== interview)), { tab: TAB, onlyOnThisMac: true })
    found.push(...readProposals(answer, piece, themes))
  }
  return newProposals(found, passages.filter(passage => passage.interview === interview), body)
}
