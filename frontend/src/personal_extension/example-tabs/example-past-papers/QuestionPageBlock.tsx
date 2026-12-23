import { useMemo, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import {
  APP_ICONS, Button, EmptyStateBlock, ListGroupBlock, ListRowBlock, NumberFieldBlock, TabPageBlock,
  TextAreaFieldBlock, WorkspacePanelBlock, WorkspaceSegmentedBlock, formatTabDayBlock, useTabLayoutBlock,
} from '@/components/kit/UIKit'
import { addTabRecordOrch, updateTabRecordOrch, useTabDraftBlock } from '@/components/kit/DataKit'
import { InkSheetBlock, TabPdfViewBlock } from '@/components/kit/DocumentKit'
import { answerOf, bodyOf, goesOnWith, type Answer } from './answerBlock'
import { FILES, TAB, attempts, nameOf, placeOf, type Attempt, type Question } from './papersBlock'
import { minutesFor } from './planBlock'
import type { Studying } from './studyingBlock'

// The question as it was printed, beside a sheet to answer it on. What is written is a try: a
// note of its own, saved while it is written, and never touched again after today.

export default function QuestionPageBlock({ studying, question, onBack, onEdit }: { studying: Studying; question: Question; onBack: () => void; onEdit: () => void }) {
  const { course, topics, today, paperOf } = studying
  const { isPhone } = useTabLayoutBlock()
  const paper = paperOf(question.code)
  const topic = topics.find(entry => entry.id === question.topic)
  const [side, setSide] = useState<'paper' | 'lecture'>('paper')
  const [round, setRound] = useState(0)
  const earlier = studying.attempts.filter(attempt => attempt.question === question.code)
  const goingOn = useMemo(() => (round === 0 ? goesOnWith(earlier, question.code, today) : undefined), // eslint-disable-next-line react-hooks/exhaustive-deps
    [round, question.code])
  const [mineId, setMineId] = useState<string | null>(goingOn?.id ?? null)
  const past = earlier.filter(attempt => attempt.id !== mineId).sort((a, b) => b.created.localeCompare(a.created))

  const lecture = course?.lectures ? `${FILES}/${course.lectures}` : null
  const file = paper?.file ? `${FILES}/${paper.file}` : null
  const reading = side === 'lecture' && lecture ? { path: lecture, page: question.lecture_page ?? 1 } : file ? { path: file, page: question.page ?? 1 } : null

  return (
    <TabPageBlock
      title={nameOf(question)}
      description={`${placeOf(question, paper)}${topic ? `, ${topic.title.toLowerCase()}` : ''}`}
      meta={`${question.marks ?? '?'} marks, about ${minutesFor(question)} min`}
      actions={[
        { key: 'back', label: 'Tonight', icon: APP_ICONS.back, onClick: onBack },
        { key: 'again', label: 'Start a new try', icon: RotateCcw, disabled: !mineId, onClick: () => { setMineId(null); setRound(now => now + 1) } },
        { key: 'edit', label: 'Change the question', icon: APP_ICONS.edit, onClick: onEdit },
      ]}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-0">
          {lecture && (
            <div className="flex flex-wrap items-center gap-3">
              <WorkspaceSegmentedBlock ariaLabel="What to look at" value={side} onChange={setSide} options={[{ value: 'paper', label: 'The question' }, { value: 'lecture', label: 'The page that answers it' }]} />
              {side === 'lecture' && <NumberFieldBlock className="w-24" value={question.lecture_page} min={1} unit="page" onChange={page => void studying.save.questions.update(question.id, { lecture_page: page })} />}
            </div>
          )}
          {isPhone && side === 'paper'
            ? <WorkspacePanelBlock className="whitespace-pre-line p-4 font-serif text-lead leading-relaxed">{question.text}</WorkspacePanelBlock>
            : reading
              ? <WorkspacePanelBlock className="flex h-[min(48dvh,760px)] flex-col lg:h-[min(66dvh,760px)] overflow-hidden"><TabPdfViewBlock key={reading.path} tab={TAB} path={reading.path} page={reading.page} className="min-h-0 flex-1" /></WorkspacePanelBlock>
              : <WorkspacePanelBlock className="whitespace-pre-line p-4 font-serif text-lead leading-relaxed">{question.text || 'This paper has no PDF.'}</WorkspacePanelBlock>}
          {side === 'lecture' && topic?.body.trim() && <WorkspacePanelBlock className="whitespace-pre-line p-4 text-body leading-relaxed"><p className="mb-1 text-label font-medium text-muted-foreground">What you want to remember</p>{topic.body}</WorkspacePanelBlock>}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TryBlock key={round} studying={studying} question={question} goingOn={goingOn} onKept={setMineId} />
          {past.length > 0 && (
            <ListGroupBlock heading="Earlier tries">
              {past.map(attempt => <PastTryBlock key={attempt.id} attempt={attempt} question={question} />)}
            </ListGroupBlock>
          )}
        </div>
      </div>
    </TabPageBlock>
  )
}

function TryBlock({ studying, question, goingOn, onKept }: { studying: Studying; question: Question; goingOn?: Attempt; onKept: (id: string) => void }) {
  const { today, standing, paperOf } = studying
  const { isPhone } = useTabLayoutBlock()
  const start = useMemo(() => answerOf(goingOn), [goingOn])
  const id = useRef(goingOn?.id ?? null)
  const [answer, setAnswer] = useTabDraftBlock<Answer>(start, async (next) => {
    const values = { body: bodyOf(next), marks: next.marks }
    if (id.current) { await updateTabRecordOrch(attempts, id.current, values); return }
    // The note is made with the first stroke or word, so looking at a question leaves nothing behind.
    const added = await addTabRecordOrch(attempts, { title: placeOf(question, paperOf(question.code)), question: question.code, day: today, how: 'written', ...values })
    id.current = added.id
    onKept(added.id)
  })
  const [by, setBy] = useState<'hand' | 'keys'>(start.text && start.strokes.length === 0 ? 'keys' : isPhone && start.strokes.length === 0 ? 'keys' : 'hand')
  const marks = question.marks ?? 0
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <WorkspaceSegmentedBlock ariaLabel="How to answer" value={by} onChange={setBy} options={[{ value: 'hand', label: 'By hand' }, { value: 'keys', label: 'Typed' }]} />
        <span className="text-label text-muted-foreground">Kept as you go</span>
      </div>
      {by === 'hand'
        ? <InkSheetBlock label="Your answer" strokes={answer.strokes} onChange={strokes => setAnswer({ ...answer, strokes })} />
        : <TextAreaFieldBlock value={answer.text} onChange={text => setAnswer({ ...answer, text })} rows={10} maxRows={24} placeholder="Your answer" />}
      <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-lead font-semibold">{marks ? `How many of the ${marks}?` : 'Say what this question is worth first'}</p>
          <p className="text-label text-muted-foreground">{answer.marks === null ? 'Mark it yourself, part by part' : standing.score !== null ? `You are at ${standing.score} now` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Your mark">
          {Array.from({ length: marks ? marks + 1 : 0 }, (_, mark) => (
            <Button key={mark} type="button" variant="outline" className="min-w-8 tabular-nums" on={answer.marks === mark} onClick={() => setAnswer({ ...answer, marks: answer.marks === mark ? null : mark })}>{mark}</Button>
          ))}
        </div>
      </WorkspacePanelBlock>
    </>
  )
}

/** One try, closed until it is asked for. */
export function PastTryBlock({ attempt, question, startsOpen = false }: { attempt: Attempt; question: Question; startsOpen?: boolean }) {
  const [open, setOpen] = useState(startsOpen)
  const { text, strokes } = useMemo(() => answerOf(attempt), [attempt])
  const isEmpty = !text && strokes.length === 0
  return (
    <>
      <ListRowBlock
        title={formatTabDayBlock(attempt.day)}
        subtitle={attempt.how === 'memory' ? 'Asked from memory' : isEmpty ? 'Nothing written here' : strokes.length ? 'Written by hand' : 'Typed'}
        meta={attempt.marks === null ? 'Not marked' : `${attempt.marks} of ${question.marks}`}
        expanded={isEmpty ? undefined : open}
        onClick={isEmpty ? undefined : () => setOpen(now => !now)}
      />
      {open && !isEmpty && (
        <div className="flex flex-col gap-3 p-4">
          {text && <p className="whitespace-pre-line text-reading leading-relaxed">{text}</p>}
          {strokes.length > 0 && <InkSheetBlock label={`What you wrote on ${formatTabDayBlock(attempt.day)}`} strokes={strokes} />}
        </div>
      )}
    </>
  )
}

export function MissingQuestionBlock({ onBack }: { onBack: () => void }) {
  return <TabPageBlock title="Question"><EmptyStateBlock title="This question is gone" description="Its paper was removed, or read again." action={{ label: 'Back to tonight', onClick: onBack }} /></TabPageBlock>
}
