import { SummaryPanelBlock, TabPageBlock, TextAreaFieldBlock, WorkspacePanelBlock, formatTabPercentBlock } from '@/components/kit/UIKit'
import { updateTabRecordOrch, useTabDraftBlock } from '@/components/kit/DataKit'
import { topics, type Topic } from './papersBlock'
import QuestionTableBlock from './questionTableBlock'
import type { Studying } from './studyingBlock'

export default function TopicPageBlock({ studying, topic, onOpen, onRemove }: { studying: Studying; topic: Topic; onOpen: (code: string) => void; onRemove: () => void }) {
  const [notes, setNotes] = useTabDraftBlock(topic.body, body => updateTabRecordOrch(topics, topic.id, { body }))
  const standing = studying.standing.topics.find(entry => entry.topic.id === topic.id)
  const mine = studying.questions.filter(question => question.topic === topic.id)
  // The newest first: it is nearest to what the exam will be.
  const inOrder = [...mine].sort((a, b) => (studying.paperOf(b.code)?.year ?? 0) - (studying.paperOf(a.code)?.year ?? 0) || (a.number ?? 0) - (b.number ?? 0))
  return (
    <TabPageBlock
      title={topic.title}
      description={`About ${Math.round(standing?.worth ?? 0)} marks in a normal paper.`}
      actions={mine.length === 0 ? [{ key: 'remove', label: 'Remove topic', destructive: true, onClick: onRemove }] : []}
      aside={(
        <>
          <SummaryPanelBlock label="You can do" value={standing?.able === null || standing === undefined ? 'Not tried' : formatTabPercentBlock(standing.able)} note={standing?.able == null ? undefined : 'of the marks, by your last tries'} />
          <WorkspacePanelBlock className="p-4"><TextAreaFieldBlock label="What you want to remember" value={notes} onChange={setNotes} rows={5} hint="Kept as you type. It is shown beside every question on this topic." /></WorkspacePanelBlock>
        </>
      )}
    >
      <QuestionTableBlock studying={studying} questions={inOrder} onOpen={question => onOpen(question.code)} />
    </TabPageBlock>
  )
}
