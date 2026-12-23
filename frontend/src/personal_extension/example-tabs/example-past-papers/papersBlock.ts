import { defineTabCollectionOrch, defineTabLogOrch, tabField, type TabLogRowBlock, type TabRecordBlock } from '@/components/kit/DataKit'

// What is kept, and where:
//
//   Example-tabs/Past papers/
//     courses/….md      one note per exam: when it is, the mark you want, how long an evening is
//     topics/….md       one note per topic, with your own notes on it as its text
//     papers/….md       one note per past paper: its year and its PDF
//     questions.csv     a line per question: its words, its marks, its topic, where to read about it
//     attempts/….md     one note per try: what you typed, what you wrote by hand, and your mark
//     files/            the PDFs: the papers, and the lectures
//
// A try is a note of its own and is never written over by the next one: how you got it wrong in
// November is what tells you, in January, that you no longer do.

export const TAB = 'example-past-papers'
export const FOLDER = 'Example-tabs/Past papers'
export const FILES = `${FOLDER}/files`

export const courses = defineTabCollectionOrch({
  tab: TAB, name: 'courses', folder: `${FOLDER}/courses`,
  fields: {
    exam: tabField.date(),
    /** Percent. */
    goal: tabField.number(),
    pass: tabField.number(),
    /** Minutes an evening. */
    evening: tabField.number(),
    /** The lectures, as one PDF among the tab's files. */
    lectures: tabField.text(),
  },
})
export type Course = TabRecordBlock<typeof courses.fields>

export const topics = defineTabCollectionOrch({
  tab: TAB, name: 'topics', folder: `${FOLDER}/topics`,
  fields: { course: tabField.text(), place: tabField.number() },
})
export type Topic = TabRecordBlock<typeof topics.fields>

export const papers = defineTabCollectionOrch({
  tab: TAB, name: 'papers', folder: `${FOLDER}/papers`,
  fields: {
    course: tabField.text(),
    year: tabField.number(),
    file: tabField.text(),
    /** Kept unseen for a mock exam: its questions are never picked for an evening. */
    kept: tabField.boolean(),
  },
})
export type Paper = TabRecordBlock<typeof papers.fields>

export const questions = defineTabLogOrch({
  tab: TAB, name: 'questions', path: `${FOLDER}/questions.csv`, key: 'code',
  columns: {
    /** Its paper and its number, `2023-4`: reading a paper again changes its lines and keeps every try. */
    code: tabField.text(),
    paper: tabField.text(),
    number: tabField.number(),
    name: tabField.text(),
    text: tabField.text(),
    marks: tabField.number(),
    topic: tabField.text(),
    /** The page of the paper it is on. */
    page: tabField.number(),
    /** The page of the lectures that answers it. */
    lecture_page: tabField.number(),
  },
})
export type Question = TabLogRowBlock<typeof questions.columns>

export const attempts = defineTabCollectionOrch({
  tab: TAB, name: 'attempts', folder: `${FOLDER}/attempts`,
  fields: {
    question: tabField.text(),
    day: tabField.date(),
    /** What the person gave themselves. Empty until they mark it. */
    marks: tabField.number(),
    /** `memory`: asked whether they still know it, without writing it out. */
    how: tabField.choice(['written', 'memory'] as const),
  },
})
export type Attempt = TabRecordBlock<typeof attempts.fields>

export const codeOf = (paper: string, number: number) => `${paper}-${number}`
export const placeOf = (question: Question, paper?: Paper) => `${paper?.year ?? paper?.title ?? 'Paper'}, question ${question.number}`
/** A question's own name, or how it begins. */
export const nameOf = (question: Question) => question.name || `${question.text.split(/\s+/).slice(0, 9).join(' ')}…`
