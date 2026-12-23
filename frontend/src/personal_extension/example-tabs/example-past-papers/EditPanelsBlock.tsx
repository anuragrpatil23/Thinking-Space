import { useState } from 'react'
import {
  DateFieldBlock, FieldRowBlock, FormActionsBlock, NumberFieldBlock, SelectFieldBlock, SidePanelBlock,
  TextAreaFieldBlock, TextFieldBlock,
} from '@/components/kit/UIKit'
import { FileDropBlock } from '@/components/kit/DataKit'
import { topicFor } from './addPaperOrch'
import { FILES, TAB, codeOf, type Course, type Question } from './papersBlock'
import type { Studying } from './studyingBlock'

const NEW = 'new'

/** One question: what it says, what it is worth, and what it is on. */
export function QuestionPanelBlock({ studying, paper, question, onClose }: { studying: Studying; paper: string; question?: Question; onClose: () => void }) {
  const { topics, questions, course, save } = studying
  const [name, setName] = useState(question?.name ?? '')
  const [text, setText] = useState(question?.text ?? '')
  const [marks, setMarks] = useState(question?.marks ?? null)
  const [page, setPage] = useState(question?.page ?? null)
  const [lecture, setLecture] = useState(question?.lecture_page ?? null)
  const [picked, setPicked] = useState<string | null>(question?.topic || null)
  const [newTopic, setNewTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const topic = picked ?? topicFor(`${name} ${text}`, topics, questions) ?? (topics.length === 0 ? NEW : null)
  const ready = Boolean((name.trim() || text.trim()) && (topic !== NEW || newTopic.trim()))
  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      const on = topic === NEW ? (await save.topics.add({ title: newTopic.trim(), course: course?.id ?? '', place: topics.length + 1 }))?.id : topic
      if (topic === NEW && !on) return
      const values = { name: name.trim(), text: text.trim(), marks, page, lecture_page: lecture, topic: on ?? '' }
      if (question) await save.questions.update(question.id, values)
      else {
        const number = Math.max(0, ...questions.filter(entry => entry.paper === paper).map(entry => entry.number ?? 0)) + 1
        await save.questions.append({ code: codeOf(paper, number), paper, number, ...values })
      }
      onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <SidePanelBlock panelKey="example-past-papers-question" eyebrow={question ? `Question ${question.number}` : 'By hand'} title={question ? 'Change the question' : 'Add a question'} onClose={onClose} onSubmit={() => void submit()} footer={<FormActionsBlock submitLabel={question ? 'Save' : 'Add question'} onCancel={onClose} busy={busy} disabled={!ready} />}>
      <TextFieldBlock label="Name" value={name} onChange={setName} placeholder="Find the eigenvalues, then diagonalise" hint="A few words you will know it by." />
      <TextAreaFieldBlock label="The question" value={text} onChange={setText} rows={6} />
      <SelectFieldBlock label="Topic" value={topic} onChange={setPicked} options={[...topics.map(entry => ({ value: entry.id, label: entry.title })), { value: NEW, label: 'A new topic' }]} hint={!picked && topic && topic !== NEW ? 'A guess from the words. Change it if it is wrong.' : undefined} />
      {topic === NEW && <TextFieldBlock label="Name the topic" value={newTopic} onChange={setNewTopic} />}
      <NumberFieldBlock label="Marks" value={marks} onChange={setMarks} min={0} max={100} />
      <FieldRowBlock>
        <NumberFieldBlock label="Page of the paper" value={page} onChange={setPage} min={1} />
        <NumberFieldBlock label="Page of the lectures" value={lecture} onChange={setLecture} min={1} />
      </FieldRowBlock>
    </SidePanelBlock>
  )
}

export function CoursePanelBlock({ studying, course, onClose, onAdded }: { studying: Studying; course?: Course; onClose: () => void; onAdded: (id: string) => void }) {
  const { save } = studying
  const [title, setTitle] = useState(course?.title ?? '')
  const [exam, setExam] = useState<string | null>(course?.exam ?? null)
  const [goal, setGoal] = useState<number | null>(course?.goal ?? 70)
  const [pass, setPass] = useState<number | null>(course?.pass ?? 40)
  const [evening, setEvening] = useState<number | null>(course?.evening ?? 60)
  const [lectures, setLectures] = useState(course?.lectures ?? '')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    const values = { title: title.trim(), exam, goal, pass, evening, lectures }
    if (course) { await save.courses.update(course.id, values); onClose() }
    else {
      const added = await save.courses.add(values)
      if (added) { onAdded(added.id); onClose() }
    }
    setBusy(false)
  }
  return (
    <SidePanelBlock panelKey="example-past-papers-course" eyebrow="Exam" title={course ? course.title : 'Add an exam'} onClose={onClose} onSubmit={() => void submit()} footer={<FormActionsBlock submitLabel={course ? 'Save' : 'Add exam'} onCancel={onClose} busy={busy} disabled={!title.trim()} />}>
      <TextFieldBlock label="What it is in" value={title} onChange={setTitle} autoFocus={!course} placeholder="Linear algebra" />
      <DateFieldBlock label="The day" value={exam} onChange={setExam} />
      <FieldRowBlock>
        <NumberFieldBlock label="Your goal" value={goal} onChange={setGoal} min={0} max={100} unit="%" />
        <NumberFieldBlock label="To pass" value={pass} onChange={setPass} min={0} max={100} unit="%" />
      </FieldRowBlock>
      <NumberFieldBlock label="An evening is" value={evening} onChange={setEvening} min={10} max={300} step={5} unit="min" />
      <FileDropBlock tab={TAB} folder={FILES} accept=".pdf" label={lectures || 'Your lectures'} hint="One PDF. Each question can point to the page that answers it." onSaved={(saved) => { const file = saved.find(entry => entry.path)?.path?.split('/').pop(); if (file) setLectures(file) }} />
    </SidePanelBlock>
  )
}
