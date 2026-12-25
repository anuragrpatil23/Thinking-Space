import { useState } from 'react'
import { useTabTaskBlock, DateFieldBlock, FieldRowBlock, FormActionsBlock, NumberFieldBlock, SelectFieldBlock, SidePanelBlock, TextAreaFieldBlock, TextFieldBlock } from '@/kit/UIKit'
import { FileDropBlock, changedValuesBlock } from '@/kit/DataKit'
import { topicFor } from './addPaperOrch'
import { FILES, TAB, codeOf, type Course, type Question } from './papersBlock'
import type { Studying } from './studyingBlock'

const NEW = 'new'

/** One question: what it says, what it is worth, and what it is on. */
export function QuestionPanelBlock({ studying, paper, question, onClose }: { studying: Studying; paper: string; question?: Question; onClose: () => void }) {
  const { topics, questions, course, save } = studying
  // The fields are one state. `topic` is what the person picked: until then the words say it.
  const [draft, setDraft] = useState({
    name: question?.name ?? '', text: question?.text ?? '', marks: question?.marks ?? null, page: question?.page ?? null,
    lecture_page: question?.lecture_page ?? null, topic: question?.topic || null, newTopic: '',
  })
  const set = (change: Partial<typeof draft>) => setDraft(current => ({ ...current, ...change }))
  const topic = draft.topic ?? topicFor(`${draft.name} ${draft.text}`, topics, questions) ?? (topics.length === 0 ? NEW : null)
  const ready = Boolean((draft.name.trim() || draft.text.trim()) && (topic !== NEW || draft.newTopic.trim()))
  const saving = useTabTaskBlock(async () => {
    const on = topic === NEW ? (await save.topics.add({ title: draft.newTopic.trim(), course: course?.id ?? '', place: topics.length + 1 }))?.id : topic
    if (topic === NEW && !on) return
    const { marks, page, lecture_page } = draft
    const values = { name: draft.name.trim(), text: draft.text.trim(), marks, page, lecture_page, topic: on ?? '' }
    if (question) await save.questions.update(question.id, changedValuesBlock(question, values))
    else {
      const number = Math.max(0, ...questions.filter(entry => entry.paper === paper).map(entry => entry.number ?? 0)) + 1
      await save.questions.append({ code: codeOf(paper, number), paper, number, ...values })
    }
    onClose()
  })
  const submit = () => { if (ready && !saving.busy) void saving.run() }
  return (
    <SidePanelBlock panelKey="example-past-papers-question" eyebrow={question ? `Question ${question.number}` : 'By hand'} title={question ? 'Change the question' : 'Add a question'} onClose={onClose} onSubmit={submit} footer={<FormActionsBlock submitLabel={question ? 'Save' : 'Add question'} onCancel={onClose} busy={saving.busy} disabled={!ready} />}>
      <TextFieldBlock label="Name" value={draft.name} onChange={name => set({ name })} placeholder="Find the eigenvalues, then diagonalise" hint="A few words you will know it by." />
      <TextAreaFieldBlock label="The question" value={draft.text} onChange={text => set({ text })} rows={6} />
      <SelectFieldBlock label="Topic" value={topic} onChange={picked => set({ topic: picked })} options={[...topics.map(entry => ({ value: entry.id, label: entry.title })), { value: NEW, label: 'A new topic' }]} hint={!draft.topic && topic && topic !== NEW ? 'A guess from the words. Change it if it is wrong.' : undefined} />
      {topic === NEW && <TextFieldBlock label="Name the topic" value={draft.newTopic} onChange={newTopic => set({ newTopic })} />}
      <NumberFieldBlock label="Marks" value={draft.marks} onChange={marks => set({ marks })} min={0} max={100} />
      <FieldRowBlock>
        <NumberFieldBlock label="Page of the paper" value={draft.page} onChange={page => set({ page })} min={1} />
        <NumberFieldBlock label="Page of the lectures" value={draft.lecture_page} onChange={lecture_page => set({ lecture_page })} min={1} />
      </FieldRowBlock>
    </SidePanelBlock>
  )
}

export function CoursePanelBlock({ studying, course, onClose, onAdded }: { studying: Studying; course?: Course; onClose: () => void; onAdded: (id: string) => void }) {
  const { save } = studying
  // As it was when the form opened: `course` follows its file.
  const [was] = useState(course)
  const [draft, setDraft] = useState({
    title: course?.title ?? '', exam: course?.exam ?? null, goal: course?.goal ?? 70, pass: course?.pass ?? 40,
    evening: course?.evening ?? 60, lectures: course?.lectures ?? '',
  } as Pick<Course, 'title' | 'exam' | 'goal' | 'pass' | 'evening' | 'lectures'>)
  const set = (change: Partial<typeof draft>) => setDraft(current => ({ ...current, ...change }))
  const ready = Boolean(draft.title.trim())
  const saving = useTabTaskBlock(async () => {
    const values = { ...draft, title: draft.title.trim() }
    if (course) await save.courses.update(course.id, changedValuesBlock(was ?? {}, values))
    else {
      const added = await save.courses.add(values)
      if (!added) return
      onAdded(added.id)
    }
    onClose()
  })
  const submit = () => { if (ready && !saving.busy) void saving.run() }
  return (
    <SidePanelBlock panelKey="example-past-papers-course" eyebrow="Exam" title={course ? course.title : 'Add an exam'} onClose={onClose} onSubmit={submit} footer={<FormActionsBlock submitLabel={course ? 'Save' : 'Add exam'} onCancel={onClose} busy={saving.busy} disabled={!ready} />}>
      <TextFieldBlock label="What it is in" value={draft.title} onChange={title => set({ title })} autoFocus={!course} placeholder="Linear algebra" />
      <DateFieldBlock label="The day" value={draft.exam} onChange={exam => set({ exam })} />
      <FieldRowBlock>
        <NumberFieldBlock label="Your goal" value={draft.goal} onChange={goal => set({ goal })} min={0} max={100} unit="%" />
        <NumberFieldBlock label="To pass" value={draft.pass} onChange={pass => set({ pass })} min={0} max={100} unit="%" />
      </FieldRowBlock>
      <NumberFieldBlock label="An evening is" value={draft.evening} onChange={evening => set({ evening })} min={10} max={300} step={5} unit="min" />
      <FileDropBlock tab={TAB} folder={FILES} accept=".pdf" label={draft.lectures || 'Your lectures'} hint="One PDF. Each question can point to the page that answers it." onSaved={(saved) => { const file = saved.find(entry => entry.path)?.path?.split('/').pop(); if (file) set({ lectures: file }) }} />
    </SidePanelBlock>
  )
}
