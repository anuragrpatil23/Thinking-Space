import { DataTableBlock, TableCellBlock, formatTabDayBlock, type DataTableColumnBlock } from '@/components/kit/UIKit'
import { nameOf, placeOf, type Question } from './papersBlock'
import { triesOf } from './planBlock'
import type { Studying } from './studyingBlock'

/** Questions with how the last try went. */
export default function QuestionTableBlock({ studying, questions, showsTopic = false, onOpen }: { studying: Studying; questions: Question[]; showsTopic?: boolean; onOpen: (question: Question) => void }) {
  const { attempts, topics, paperOf } = studying
  const last = (question: Question) => triesOf(question.code, attempts).pop()
  const columns: Array<DataTableColumnBlock<Question>> = [
    { key: 'name', header: 'Question', width: '46%', cell: question => <TableCellBlock primary={<span className="font-medium">{nameOf(question)}</span>} secondary={placeOf(question, paperOf(question.code))} />, sortValue: question => question.code },
    ...(showsTopic ? [{ key: 'topic', header: 'Topic', cell: (question: Question) => topics.find(topic => topic.id === question.topic)?.title ?? <span className="text-warning">Not said yet</span>, sortValue: (question: Question) => question.topic, hideOnPhone: true }] : []),
    { key: 'marks', header: 'Marks', align: 'right', cell: question => question.marks ?? <span className="text-warning">?</span> },
    {
      key: 'last', header: 'Last try', align: 'right',
      cell: (question) => { const entry = last(question); return entry ? <TableCellBlock primary={`${entry.marks} of ${question.marks}`} secondary={formatTabDayBlock(entry.day)} /> : <span className="text-muted-foreground">Not tried</span> },
      sortValue: (question) => { const entry = last(question); return entry ? (entry.marks ?? 0) / (question.marks || 1) : -1 },
    },
  ]
  return <DataTableBlock rows={questions} columns={columns} rowKey={question => question.code} onRowClick={onOpen} />
}
