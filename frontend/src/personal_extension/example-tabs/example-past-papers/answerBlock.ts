import { joinInkFencedBlock, splitInkFencedBlock, type InkSheetStrokeBlock } from '@/components/kit/DocumentKit'
import type { Attempt } from './papersBlock'

// One try, as it is being written: the words, the ink and the mark, saved together. They share
// one note, so two saves at once can never lose one another.

export interface Answer { text: string; strokes: InkSheetStrokeBlock[]; marks: number | null }
export const NO_ANSWER: Answer = { text: '', strokes: [], marks: null }

export function answerOf(attempt: Pick<Attempt, 'body' | 'marks'> | undefined): Answer {
  if (!attempt) return NO_ANSWER
  const { body, strokes } = splitInkFencedBlock(attempt.body)
  return { text: body.trimEnd(), strokes, marks: attempt.marks }
}
export const bodyOf = ({ text, strokes }: Answer) => joinInkFencedBlock(text, strokes)

/** There is ink in the note that cannot be read. Writing on top of it would throw it away, so nothing does. */
export const isInkBroken = (body: string) => /```ink\b/.test(body) && splitInkFencedBlock(body).strokes.length === 0

/** Today's own try, to go on with. One from another day is history, and is never written on again. */
export const goesOnWith = (attempts: Attempt[], code: string, today: string): Attempt | undefined =>
  attempts.filter(attempt => attempt.question === code && attempt.how !== 'memory' && attempt.day === today && !isInkBroken(attempt.body)).sort((a, b) => a.created.localeCompare(b.created)).pop()
