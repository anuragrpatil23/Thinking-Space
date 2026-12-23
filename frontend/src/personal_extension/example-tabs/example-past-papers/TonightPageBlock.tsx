import { Check } from 'lucide-react'
import {
  EmptyStateBlock, ListGroupBlock, ListRowBlock, SummaryPanelBlock, TabPageBlock, TabSectionBlock,
  WorkspacePanelBlock, formatTabCountBlock, formatTabDayBlock, formatTabPercentBlock, type TabActionBlock,
} from '@/components/kit/UIKit'
import { nameOf, placeOf } from './papersBlock'
import { daysBetween, leaveAlone, triesOf, weekOf, type Job, type TopicStanding } from './planBlock'
import ScoreBlock from './ScoreBlock'
import type { Studying } from './studyingBlock'

const often = ({ years }: TopicStanding) => {
  const asked = years.filter(year => year.marks > 0).length
  return asked === years.length ? 'In every paper' : `In ${asked} of ${years.length} papers`
}

function whyOf(job: Job): string {
  if (job.kind === 'recall') return `You knew it on ${formatTabDayBlock(job.last?.day)}. Checking that it stuck.`
  if (job.kind === 'again') return `${often(job.topic)}. You got ${job.last?.marks} of ${job.question.marks} on ${formatTabDayBlock(job.last?.day)}.`
  if (job.topic.able === null) return `${often(job.topic)}, and you have not tried one yet.`
  return `${often(job.topic)}. You get about ${formatTabPercentBlock(job.topic.able)} of these marks.`
}

export default function TonightPageBlock({ studying, actions, onOpen, onRecall }: { studying: Studying; actions: TabActionBlock[]; onOpen: (code: string) => void; onRecall: (code: string) => void }) {
  const { course, plan, standing, attempts, today, questions, paperOf } = studying
  const left = course?.exam ? daysBetween(today, course.exam) : null
  const when = left === null ? '' : left > 1 ? `Exam in ${left} days` : left === 1 ? 'Exam tomorrow' : left === 0 ? 'Exam today' : 'The exam is over'
  const minutes = plan.reduce((sum, job) => sum + job.minutes, 0)
  const week = weekOf(attempts, today)
  const doneToday = (code: string) => triesOf(code, attempts.filter(attempt => attempt.day === today)).pop()
  const known = leaveAlone(standing)
  const targets = plan.filter(job => job.kind !== 'recall').slice(0, 2).map(job => job.topic)
  const worth = Math.round(targets.reduce((sum, topic) => sum + topic.worth, 0))

  const sevenDays = <SummaryPanelBlock label="Last seven days" rows={[{ label: 'Evenings', value: week.evenings }, { label: 'Questions done', value: week.tries }, { label: 'Written by hand', value: week.byHand }]} />
  return (
    <TabPageBlock
      title="Tonight"
      description={plan.length ? `${minutes} minutes, picked by the marks they are likely to bring you.` : 'What to do this evening, for the most marks.'}
      meta={when}
      actions={actions}
      aside={(
        <>
          <ScoreBlock studying={studying} />
          <div className="hidden xl:block">{sevenDays}</div>
        </>
      )}
    >
      {plan.length === 0
        ? <EmptyStateBlock title={left !== null && left < 0 ? 'The exam is over' : questions.length === 0 ? 'Add your first past paper' : 'Nothing needs doing tonight'} description={left !== null && left < 0 ? 'Everything you wrote is still here.' : questions.length === 0 ? 'Drop its PDF under Papers. It is cut into questions, and tonight’s list begins there.' : 'You did what is due. Rest, or pick any question under Ten years.'} />
        : (
          <ListGroupBlock>
            {plan.map((job) => {
              const { code } = job.question
              const done = doneToday(code)
              return (
                <ListRowBlock
                  key={code}
                  title={<span className="whitespace-normal text-lead">{nameOf(job.question)}</span>}
                  subtitle={<span className="whitespace-normal">{whyOf(job)}<br />{placeOf(job.question, paperOf(code))}, {job.question.marks} marks, {job.minutes} min</span>}
                  trailing={done
                    ? <span className="flex items-center gap-1 text-body font-semibold text-success"><Check className="h-4 w-4" aria-hidden />{done.how === 'memory' ? 'Asked' : `${done.marks} of ${job.question.marks}`}</span>
                    : <span className="text-lead font-semibold text-success" title="Marks this is likely to bring you in the exam. A guess.">+{Math.max(1, Math.round(job.gain))}</span>}
                  onClick={() => (job.kind === 'recall' ? onRecall(code) : onOpen(code))}
                />
              )
            })}
          </ListGroupBlock>
        )}
      {targets.length > 0 && (
        <TabSectionBlock title="Why these">
          <WorkspacePanelBlock className="max-w-[70ch] p-4 text-body leading-relaxed text-muted-foreground">
            <p>
              {targets.map(({ topic }, at) => (at ? topic.title.charAt(0).toLowerCase() + topic.title.slice(1) : topic.title)).join(' and ')} {targets.length > 1 ? 'are' : 'is'} worth about {formatTabCountBlock(worth, 'mark')} in a normal paper, and {targets.length > 1 ? 'they are' : 'it is'} where you lose the most for the time {targets.length > 1 ? 'they take' : 'it takes'}.
              {known && ` ${known.topic.title} is worth ${Math.round(known.worth)}, and you already get ${formatTabPercentBlock(known.able ?? 0)} of it. An evening there would bring you almost nothing.`}
            </p>
          </WorkspacePanelBlock>
        </TabSectionBlock>
      )}
      {/* Where there is no room beside the list, the totals come after it. */}
      <div className="xl:hidden">{sevenDays}</div>
    </TabPageBlock>
  )
}
