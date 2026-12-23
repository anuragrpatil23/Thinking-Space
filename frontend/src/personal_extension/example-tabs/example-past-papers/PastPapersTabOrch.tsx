import { useState } from 'react'
import { CalendarClock, GraduationCap, Grid3x3, Moon, Plus, ScrollText } from 'lucide-react'
import {
  DataStateBlock, EmptyStateBlock, InitialMarkBlock, TabPageBlock, TabWorkspaceBlock, formatTabDayBlock,
  formatTabPercentBlock, useTabPlaceBlock, type TabActionBlock, type WorkspaceNavSectionBlock,
} from '@/components/kit/UIKit'
import { useTabSettingsBlock } from '@/components/kit/DataKit'
import { CoursePanelBlock, QuestionPanelBlock } from './EditPanelsBlock'
import { PaperPageBlock, PapersPageBlock } from './PapersPageBlock'
import { TAB, type Question } from './papersBlock'
import { triesOf } from './planBlock'
import QuestionPageBlock, { MissingQuestionBlock } from './QuestionPageBlock'
import RecallPageBlock from './RecallPageBlock'
import { useStudyingBlock } from './studyingBlock'
import TenYearsPageBlock from './TenYearsPageBlock'
import TonightPageBlock from './TonightPageBlock'
import TopicPageBlock from './TopicPageBlock'

// ─────────────────────────────────────────────────────────────────────────────
// EXAMPLE: Past papers, for anyone with an exam coming.
//
// Papers are cut into questions. Every try is kept: what was written, by hand or typed, and the
// mark the person gave it. From those two things it works out where they would stand today, and
// which questions tonight are likely to bring the most marks (planBlock.ts, no AI).
// ─────────────────────────────────────────────────────────────────────────────

type Place = { view: 'tonight' | 'years' | 'papers' } | { view: 'question' | 'recall'; code: string } | { view: 'topic' | 'paper'; id: string }
const SETTINGS = { course: '' }

export default function PastPapersTabOrch() {
  const [settings, setSettings] = useTabSettingsBlock(TAB, SETTINGS)
  const studying = useStudyingBlock(settings.course)
  const [place, setPlace] = useTabPlaceBlock<Place>(TAB, { view: 'tonight' })
  const [panel, setPanel] = useState<{ kind: 'course' | 'new-course' } | { kind: 'question'; paper: string; question?: Question } | null>(null)
  const { course, courses, topics, papers, questions, standing, plan, attempts, today, save } = studying

  const topic = place.view === 'topic' ? topics.find(entry => entry.id === place.id) : undefined
  const paper = place.view === 'paper' ? papers.find(entry => entry.id === place.id) : undefined
  const question = 'code' in place ? questions.find(entry => entry.code === place.code) : undefined
  const left = plan.filter(job => triesOf(job.question.code, attempts.filter(attempt => attempt.day === today)).length === 0).length
  const tonight = () => setPlace({ view: 'tonight' })
  const openQuestion = (code: string) => setPlace({ view: 'question', code })

  const sections: WorkspaceNavSectionBlock[] = course ? [
    {
      id: 'views', label: course.title,
      items: [
        { id: 'tonight', label: 'Tonight', icon: Moon, trailing: left || undefined, active: place.view === 'tonight', onSelect: tonight },
        { id: 'years', label: papers.length === 10 ? 'Ten years' : 'All years', icon: Grid3x3, active: place.view === 'years', onSelect: () => setPlace({ view: 'years' }) },
        { id: 'papers', label: 'Papers', icon: ScrollText, trailing: String(papers.length), active: place.view === 'papers' || place.view === 'paper', onSelect: () => setPlace({ view: 'papers' }) },
      ],
    },
    ...(topics.length ? [{
      id: 'topics', label: 'Topics', trailing: 'you can do',
      items: standing.topics.map(({ topic: entry, able }) => ({ id: entry.id, label: entry.title, leading: <InitialMarkBlock name={entry.title} />, trailing: able === null ? 'Not tried' : formatTabPercentBlock(able), active: topic?.id === entry.id || question?.topic === entry.id, onSelect: () => setPlace({ view: 'topic' as const, id: entry.id }) })),
    }] : []),
    {
      id: 'exams', label: courses.length > 1 ? 'Other exams' : 'Exams',
      items: [
        ...courses.filter(entry => entry.id !== course.id).map(entry => ({ id: entry.id, label: entry.title, icon: CalendarClock, trailing: entry.exam ? formatTabDayBlock(entry.exam) : undefined, active: false, onSelect: () => { setSettings({ course: entry.id }); tonight() } })),
        { id: 'add', label: 'Add an exam', icon: Plus, active: false, onSelect: () => setPanel({ kind: 'new-course' }) },
      ],
    },
  ] : []

  const actions: TabActionBlock[] = [{ key: 'exam', label: 'Change the exam', icon: CalendarClock, onClick: () => setPanel({ kind: 'course' }) }]

  const page = () => {
    if (!course) {
      return (
        <TabPageBlock title="Tonight" description="What to do this evening, for the most marks.">
          <EmptyStateBlock icon={GraduationCap} title="Which exam is coming?" description="Name it and give its day. Then drop its past papers, and every evening you get the questions that are likely to bring you the most." action={{ label: 'Add an exam', icon: Plus, onClick: () => setPanel({ kind: 'new-course' }) }} />
        </TabPageBlock>
      )
    }
    if ('code' in place) {
      if (!question) return <MissingQuestionBlock onBack={tonight} />
      if (place.view === 'recall') return <RecallPageBlock key={question.code} studying={studying} question={question} onDone={tonight} onTry={() => openQuestion(question.code)} />
      return <QuestionPageBlock key={question.code} studying={studying} question={question} onBack={tonight} onEdit={() => setPanel({ kind: 'question', paper: question.paper, question })} />
    }
    if (topic) return <TopicPageBlock key={topic.id} studying={studying} topic={topic} onOpen={openQuestion} onRemove={() => { void save.topics.remove(topic.id); setPlace({ view: 'years' }) }} />
    if (paper) return <PaperPageBlock key={paper.id} studying={studying} paper={paper} onAdd={() => setPanel({ kind: 'question', paper: paper.id })} onEdit={entry => setPanel({ kind: 'question', paper: paper.id, question: entry })} onRemove={() => { void save.papers.remove(paper.id); setPlace({ view: 'papers' }) }} />
    if (place.view === 'years') return <TenYearsPageBlock studying={studying} onTopic={id => setPlace({ view: 'topic', id })} onQuestion={openQuestion} onPaper={id => setPlace({ view: 'paper', id })} />
    if (place.view === 'papers') return <PapersPageBlock studying={studying} onOpen={id => setPlace({ view: 'paper', id })} />
    return <TonightPageBlock studying={studying} actions={actions} onOpen={openQuestion} onRecall={code => setPlace({ view: 'recall', code })} />
  }

  return (
    <TabWorkspaceBlock tab={TAB} title="Past papers" sections={sections}>
      {studying.status !== 'ready' || studying.unreadable.length > 0
        ? <DataStateBlock status={studying.status} error={studying.error} onRetry={() => void studying.reload()} unreadable={studying.unreadable} isEmpty={false} empty={null}>{page()}</DataStateBlock>
        : page()}
      {panel?.kind === 'question' && <QuestionPanelBlock studying={studying} paper={panel.paper} question={panel.question} onClose={() => setPanel(null)} />}
      {(panel?.kind === 'course' || panel?.kind === 'new-course') && <CoursePanelBlock studying={studying} course={panel.kind === 'course' ? course : undefined} onClose={() => setPanel(null)} onAdded={id => setSettings({ course: id })} />}
    </TabWorkspaceBlock>
  )
}
