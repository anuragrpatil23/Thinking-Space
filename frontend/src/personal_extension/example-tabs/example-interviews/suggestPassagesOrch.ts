import { findTextPassageBlock } from '@/components/kit/DocumentKit'
import { TabAiProblemBlock, aiShapeBlock, askTabAiShapeOrch, findQuotationBlock } from '@/components/kit/AIKit'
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

const INSTRUCTIONS = [
  'You are helping a researcher who has marked passages of interviews by theme. Find passages in the ANSWERS that belong to one of the themes.',
  'Copy the words exactly, one or two sentences each. "opposite" is for when the person says the reverse of the theme. At most five passages. If nothing fits, give none.',
].join('\n\n')

const SHAPE = aiShapeBlock.object({
  passages: aiShapeBlock.array(aiShapeBlock.object({
    theme: aiShapeBlock.number({ integer: true, description: 'the number of the theme' }),
    stance: aiShapeBlock.enum(['says', 'opposite']),
    quote: aiShapeBlock.string({ description: 'the exact words, copied from an answer' }),
    why: aiShapeBlock.string({ description: 'in under ten words' }),
  })),
})
export interface FoundPassage { theme: number; stance: Passage['stance']; quote: string; why: string }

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
  return [`THEMES\n${list}`, `INTERVIEW\n${said}`].join('\n\n')
}

/** Those that name a real theme and whose words really are in an answer of the piece. */
export function readProposals(passages: FoundPassage[], piece: Turn[], themes: Theme[]): Proposal[] {
  return passages.flatMap(({ theme: number, stance, quote, why }) => {
    const theme = themes[number - 1]
    if (!theme) return []
    for (const turn of piece) {
      const found = turn.asks ? null : findQuotationBlock(turn.text, quote)
      if (found) return [{ theme: theme.id, quote: found.text, near: turn.start + found.start, stance, why: why.slice(0, 120) }]
    }
    return []
  })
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

export interface LookedFor {
  proposals: Proposal[]
  /** The pieces whose answer could not be read, by their place: give them as `only` to try those again. */
  unread: number[]
  /** How many pieces the interview has. */
  of: number
}

/** A small model now and then answers in no shape at all. That is about its piece, and the others stand. */
const isAboutOnePiece = (cause: unknown): boolean => cause instanceof TabAiProblemBlock && (cause.problem === 'shape' || cause.problem === 'too-long')

/** Fails only when there is nothing to show for it: no AI on this Mac, or it stopped before its first answer. */
export async function suggestPassagesOrch({ body, turns, themes, passages, interview, only }: { body: string; turns: Turn[]; themes: Theme[]; passages: Passage[]; interview: string; only?: number[] }): Promise<LookedFor> {
  const pieces = piecesOf(turns).filter(piece => piece.some(turn => !turn.asks))
  const examples = passages.filter(passage => passage.interview !== interview)
  const asked = only ?? pieces.map((_, at) => at)
  const found: Proposal[] = []
  const unread: number[] = []
  for (const [turn, at] of asked.entries()) {
    try {
      const { value } = await askTabAiShapeOrch({ tab: TAB, task: 'find-passages', version: 1, instructions: INSTRUCTIONS, shape: SHAPE, onlyOnThisMac: true }, questionFor(pieces[at], themes, examples))
      found.push(...readProposals(value.passages, pieces[at], themes))
    } catch (cause) {
      if (isAboutOnePiece(cause)) { unread.push(at); continue }
      // The AI is gone, so the rest need not be asked. What was read before is kept.
      if (unread.length === turn) throw cause
      unread.push(...asked.slice(turn))
      break
    }
  }
  return { proposals: newProposals(found, passages.filter(passage => passage.interview === interview), body), unread, of: pieces.length }
}
