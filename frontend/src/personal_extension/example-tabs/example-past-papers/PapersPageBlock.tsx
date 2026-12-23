import { useState } from 'react'
import {
  APP_ICONS, BannerBlock, DataTableBlock, EmptyStateBlock, SwitchFieldBlock, TabPageBlock, TableCellBlock,
  WorkspacePanelBlock, formatTabCountBlock, showTabErrorNoticeBlock, showTabNoticeBlock,
  type DataTableColumnBlock,
} from '@/components/kit/UIKit'
import { FileDropBlock, type TabSavedFileBlock } from '@/components/kit/DataKit'
import { useOpenVaultFileBlock } from '@/components/kit/DocumentKit'
import { readPaperOrch } from './addPaperOrch'
import { FILES, TAB, type Paper, type Question } from './papersBlock'
import { triesOf } from './planBlock'
import QuestionTableBlock from './questionTableBlock'
import { yearIn } from './splitPaperBlock'
import type { Studying } from './studyingBlock'

export function PapersPageBlock({ studying, onOpen }: { studying: Studying; onOpen: (paper: string) => void }) {
  const { papers, questions, attempts, topics, course, save } = studying
  const [reading, setReading] = useState<string | null>(null)
  const of = (paper: Paper) => questions.filter(question => question.paper === paper.id)
  const marksOf = (paper: Paper) => of(paper).reduce((sum, question) => sum + (question.marks ?? 0), 0)
  const triedOf = (paper: Paper) => of(paper).filter(question => triesOf(question.code, attempts).length > 0).length

  const take = async (saved: TabSavedFileBlock[]) => {
    let last: string | null = null
    for (const { path, name } of saved) {
      const file = path?.split('/').pop()
      if (!file || !/\.pdf$/i.test(file) || papers.some(paper => paper.file === file)) continue
      const year = yearIn(file)
      const paper = await save.papers.add({ title: year ? `${year} paper` : file.replace(/\.pdf$/i, ''), course: course?.id ?? '', year, file, kept: false })
      if (!paper) continue
      last = paper.id
      setReading(name)
      try {
        const { found, why } = await readPaperOrch(paper, topics, save.questions.rows)
        showTabNoticeBlock({ text: why ?? `${paper.title}: ${formatTabCountBlock(found, 'question')} found. Look them over.` })
      } catch (error) {
        showTabErrorNoticeBlock(`${name} is kept, but could not be read`, error)
      }
    }
    setReading(null)
    if (last) onOpen(last)
  }

  const columns: Array<DataTableColumnBlock<Paper>> = [
    { key: 'title', header: 'Paper', cell: paper => <TableCellBlock primary={<span className="font-medium">{paper.title}</span>} secondary={paper.kept ? 'Kept for a mock exam' : undefined} />, sortValue: paper => paper.year, sortFirst: 'desc' },
    { key: 'questions', header: 'Questions', align: 'right', cell: paper => of(paper).length, sortValue: paper => of(paper).length },
    { key: 'marks', header: 'Marks', align: 'right', cell: marksOf, sortValue: marksOf, hideOnPhone: true },
    { key: 'tried', header: 'Tried', align: 'right', cell: triedOf, sortValue: triedOf },
  ]
  return (
    <TabPageBlock title="Papers" description="Add a past paper and it is cut into its questions." meta={formatTabCountBlock(papers.length, 'paper')}>
      <FileDropBlock tab={TAB} folder={FILES} accept=".pdf" label={reading ? `Reading ${reading}…` : 'Add past papers'} hint="PDFs, one a year. They stay in your vault." onSaved={saved => void take(saved)} />
      {papers.length > 0 && <DataTableBlock rows={papers} columns={columns} rowKey={paper => paper.id} onRowClick={paper => onOpen(paper.id)} initialSort={{ key: 'title', direction: 'desc' }} />}
    </TabPageBlock>
  )
}

/** One paper, to look over after it was read: what each question is on, and what it is worth. */
export function PaperPageBlock({ studying, paper, onEdit, onAdd, onRemove }: { studying: Studying; paper: Paper; onEdit: (question: Question) => void; onAdd: () => void; onRemove: () => void }) {
  const { questions, topics, save } = studying
  const openFile = useOpenVaultFileBlock()
  const mine = questions.filter(question => question.paper === paper.id)
  const open = mine.filter(question => !question.topic || !question.marks).length
  const again = async () => {
    try {
      const { found, why } = await readPaperOrch(paper, topics, save.questions.rows)
      showTabNoticeBlock({ text: why ?? `${formatTabCountBlock(found, 'question')} read` })
    } catch (error) {
      showTabErrorNoticeBlock('Could not read the paper', error)
    }
  }
  return (
    <TabPageBlock
      title={paper.title}
      description={mine.length === 0 ? undefined : `${formatTabCountBlock(mine.length, 'question')}, ${mine.reduce((sum, question) => sum + (question.marks ?? 0), 0)} marks. Click one to change it.`}
      actions={[
        { key: 'add', label: 'Add a question', icon: APP_ICONS.add, primary: true, onClick: onAdd },
        ...(paper.file ? [{ key: 'open', label: 'Open the PDF', icon: APP_ICONS.file, onClick: () => openFile(`${FILES}/${paper.file}`) }, { key: 'read', label: 'Read it again', icon: APP_ICONS.refresh, onClick: () => void again() }] : []),
        { key: 'remove', label: 'Remove paper', destructive: true, onClick: onRemove },
      ]}
    >
      {open > 0 && <BannerBlock tone="warn" title={`${formatTabCountBlock(open, 'question')} without a topic or marks`}>They are left out of tonight’s list until you say.</BannerBlock>}
      <WorkspacePanelBlock className="p-4"><SwitchFieldBlock label="Keep it for a mock exam" description="Its questions are never picked for an evening, so you meet them for the first time then." checked={paper.kept} onChange={kept => void save.papers.update(paper.id, { kept })} /></WorkspacePanelBlock>
      {mine.length === 0
        ? <EmptyStateBlock icon={APP_ICONS.file} title="No questions yet" description="Add each question with its topic and marks. Then it can come up in an evening." />
        : <QuestionTableBlock studying={studying} questions={mine} showsTopic onOpen={onEdit} />}
    </TabPageBlock>
  )
}
