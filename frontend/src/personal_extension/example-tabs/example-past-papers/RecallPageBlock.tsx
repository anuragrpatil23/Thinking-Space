import { useState } from 'react'
import { Button, ListGroupBlock, TabPageBlock, WorkspacePanelBlock, formatTabDayBlock } from '@/components/kit/UIKit'
import { placeOf, type Question } from './papersBlock'
import { triesOf } from './planBlock'
import { PastTryBlock } from './QuestionPageBlock'
import type { Studying } from './studyingBlock'

/** For the bus: something they once knew. Think of the answer, look at what they wrote, say yes or no. */
export default function RecallPageBlock({ studying, question, onDone, onTry }: { studying: Studying; question: Question; onDone: () => void; onTry: () => void }) {
  const { attempts, today, paperOf, save } = studying
  const [shown, setShown] = useState(false)
  const tries = triesOf(question.code, attempts)
  const last = tries[tries.length - 1]
  const written = [...tries].reverse().find(attempt => attempt.how !== 'memory' && attempt.body.trim()) ?? last
  const say = async (knows: boolean) => {
    const had = last?.marks ?? question.marks ?? 0
    // Half of it, when it did not stick: it was there once, and it comes back quicker than something new.
    await save.attempts.add({ title: placeOf(question, paperOf(question.code)), question: question.code, day: today, how: 'memory', marks: knows ? had : Math.floor(had / 2) })
    onDone()
  }
  return (
    <TabPageBlock title="Do you still know it?" description={`You got ${last?.marks ?? '?'} of ${question.marks} on ${formatTabDayBlock(last?.day)}. Say the answer to yourself first.`} meta={placeOf(question, paperOf(question.code))}>
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-4">
        <WorkspacePanelBlock className="whitespace-pre-line p-5 font-serif text-page font-normal leading-relaxed">{question.text}</WorkspacePanelBlock>
        {!shown
          ? <Button type="button" onClick={() => setShown(true)}>Show what I wrote</Button>
          : (
            <>
              {written && <ListGroupBlock heading="Your answer then"><PastTryBlock attempt={written} question={question} startsOpen /></ListGroupBlock>}
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant="outline" onClick={() => void say(false)}>Not any more</Button>
                <Button type="button" onClick={() => void say(true)}>I still know it</Button>
              </div>
              <Button type="button" variant="link" onClick={onTry}>Write it out again instead</Button>
            </>
          )}
      </div>
    </TabPageBlock>
  )
}
