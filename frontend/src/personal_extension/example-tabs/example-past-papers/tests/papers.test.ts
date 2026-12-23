import { describe, expect, it } from 'vitest'
import { splitInkFencedBlock } from '@/components/kit/DocumentKit'
import exampleFiles from '../exampleFilesBlock'
import type { Attempt, Course, Paper, Question, Topic } from '../papersBlock'
import { ableOf, changesOf, daysBetween, leaveAlone, planTonight, standingOf, triesOf } from '../planBlock'
import { answerOf, bodyOf, goesOnWith } from '../answerBlock'
import { splitPaper, yearIn } from '../splitPaperBlock'

const TODAY = '2026-12-22'
const files = exampleFiles(TODAY)
const notes = <T>(folder: string) => files.flatMap(file => ('fields' in file && file.path.startsWith(folder) ? [{ ...file.fields, body: file.body ?? '' } as T] : []))
const [course] = notes<Course>('courses/')
const topics = notes<Topic>('topics/')
const papers = notes<Paper>('papers/')
const attempts = notes<Attempt>('attempts/')
const questions = files.flatMap(file => ('columns' in file ? file.rows.map((row, at) => ({ id: String(at), ...Object.fromEntries(file.columns.map((name, cell) => [name, row[cell]])) }) as unknown as Question) : []))
const all = { course, topics, papers, questions, attempts, today: TODAY }
const attempt = (question: string, day: string, marks: number | null): Attempt => ({ id: `${question}-${day}`, question, day, marks, how: 'written', created: `${day}T18:00:00Z`, body: '' }) as Attempt

describe('the made-up papers', () => {
  it('add up to 100 marks, every year', () => {
    for (const paper of papers) expect(questions.filter(question => question.paper === paper.id).reduce((sum, question) => sum + (question.marks ?? 0), 0), String(paper.year)).toBe(100)
    expect(questions).toHaveLength(90)
  })
  it('hold one try written by hand', () => {
    const [written] = attempts.filter(entry => entry.body.includes('```ink'))
    expect(written.question).toBe('2021-4')
    expect(splitInkFencedBlock(written.body).strokes.length).toBeGreaterThan(60)
  })
})

describe('tonight', () => {
  const plan = planTonight(all)
  it('goes where the marks are, and asks once about something known', () => {
    expect(plan.map(job => [job.kind, job.question.topic])).toEqual([['new', 'least-squares'], ['new', 'eigenvalues'], ['recall', 'vector-spaces']])
    expect(plan.reduce((sum, job) => sum + job.minutes, 0)).toBeLessThanOrEqual(course.evening!)
    expect(plan[2].question.code).toBe('2019-2')
    expect(leaveAlone(standingOf(topics, papers, questions, attempts, TODAY))?.topic.id).toBe('row-reduction')
  })
  it('does not change while the evening goes on', () => {
    expect(planTonight({ ...all, attempts: [...attempts, attempt(plan[0].question.code, TODAY, 12), attempt(plan[2].question.code, TODAY, 0)] })).toEqual(plan)
  })
  it('never picks from a paper kept for the mock exam, and stops when the exam is over', () => {
    expect(planTonight({ ...all, papers: papers.map(paper => ({ ...paper, kept: true })) })).toEqual([])
    expect(planTonight({ ...all, course: { ...course, exam: '2026-12-21' } })).toEqual([])
    expect(plan.some(job => job.question.paper === '2026')).toBe(false)
  })
  it('gives a short evening one question, and never one from last night', () => {
    expect(planTonight({ ...all, course: { ...course, evening: 10 } }).filter(job => job.kind !== 'recall')).toHaveLength(1)
    const only = { ...all, papers: papers.filter(paper => paper.year === 2021), questions: questions.filter(question => question.code === '2021-4') }
    expect(planTonight({ ...only, attempts: [attempt('2021-4', '2026-12-21', 2)] })).toEqual([])
    expect(planTonight({ ...only, attempts: [attempt('2021-4', '2026-12-15', 2)] })[0]).toMatchObject({ kind: 'again' })
  })
  it('leaves a question longer alone each time it was known', () => {
    const only = questions.filter(question => question.code === '2019-2')
    const kinds = (tries: Attempt[]) => planTonight({ ...all, questions: only, attempts: tries }).map(job => job.kind)
    expect(kinds([attempt('2019-2', '2026-12-14', 12)])).toEqual(['recall'])
    expect(kinds([attempt('2019-2', '2026-12-01', 12), attempt('2019-2', '2026-12-14', 12)])).toEqual([])
    expect(kinds([attempt('2019-2', '2026-11-20', 12), attempt('2019-2', '2026-12-08', 12)])).toEqual(['recall'])
  })
})

describe('where they stand', () => {
  const standing = standingOf(topics, papers, questions, attempts, TODAY)
  it('counts nothing for what was never tried', () => {
    expect(standing.topics.find(topic => topic.topic.id === 'least-squares')?.able).toBeNull()
    expect(standing.score).toBeGreaterThan(45)
    expect(standing.score).toBeLessThan(65)
    expect(standing.tried).toBe(30)
    expect(standingOf(topics, papers, questions, [], TODAY).score).toBeNull()
  })
  it('goes by the last try, and more by a new one than an old one', () => {
    const two = questions.filter(question => ['2017-5', '2018-5'].includes(question.code))
    expect(ableOf('determinants', two, [attempt('2017-5', '2026-12-01', 0), attempt('2017-5', '2026-12-20', 10)], TODAY)).toBe(1)
    const mixed = ableOf('determinants', two, [attempt('2017-5', '2026-10-01', 0), attempt('2018-5', '2026-12-20', 10)], TODAY)!
    expect(mixed).toBeGreaterThan(0.8)
    expect(triesOf('2017-5', [attempt('2017-5', TODAY, null)])).toEqual([])
  })
  it('sees that eigenvalues and least squares grew', () => {
    expect(changesOf(standing).map(change => [change.topic.id, change.from, change.to])).toEqual(expect.arrayContaining([['eigenvalues', 17, 22], ['least-squares', 8, 12]]))
  })
  it('counts days across a change of clocks', () => {
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31)
  })
})

describe('reading any paper', () => {
  const item = (text: string, x: number, y: number) => ({ text, x, y, width: text.length * 5, height: 10, fontName: 'f' })
  const page = (...items: ReturnType<typeof item>[]) => ({ width: 595, height: 842, items })
  it('takes only the next number at the left edge for a new question', () => {
    const found = splitPaper({ pages: [page(item('Question 1', 50, 50), item('State the law in 3 lines. (4 marks)', 50, 70), item('2. a wrapped line that begins so', 120, 90), item('7. not the next one', 50, 100), item('Question 2 Explain. [6 marks]', 50, 120), item('Page 1 of 2', 280, 800)), page(item('and draw it. [2]', 60, 50), item('[Total 9]', 400, 70))] })
    expect(found.map(({ number, marks, page: at }) => [number, marks, at])).toEqual([[1, 4, 1], [2, 9, 1]])
    expect(found[1].text).toBe('Explain.\nand draw it.')
    expect(found[0].text).toContain('7. not the next one')
  })
  it('says it does not know the marks rather than guess, and finds nothing where nothing is numbered', () => {
    expect(splitPaper({ pages: [page(item('1) Discuss.', 50, 50))] })).toEqual([{ number: 1, text: 'Discuss.', marks: null, page: 1 }])
    expect(splitPaper({ pages: [page(item('An essay paper.', 50, 50))] })).toEqual([])
  })
  it('finds the year in a file’s name', () => {
    expect([yearIn('LA_Jan2019 (2).pdf'), yearIn('paper-2020-2021.pdf'), yearIn('resit 120190.pdf')]).toEqual([2019, 2021, null])
  })
})

describe('a try', () => {
  it('goes on with today’s own, and never with one from another day, from memory, or whose ink cannot be read', () => {
    const today = { ...attempt('2021-4', TODAY, null), id: 'now' }
    expect(goesOnWith([attempt('2021-4', '2026-12-21', 3), today], '2021-4', TODAY)?.id).toBe('now')
    expect(goesOnWith([attempt('2021-4', '2026-12-21', 3)], '2021-4', TODAY)).toBeUndefined()
    expect(goesOnWith([{ ...today, how: 'memory' }], '2021-4', TODAY)).toBeUndefined()
    expect(goesOnWith([{ ...today, body: '```ink\n{ half a fi\n```\n' }], '2021-4', TODAY)).toBeUndefined()
  })
  it('comes back from its note as it went in: the words, the ink and the mark', () => {
    const [written] = attempts.filter(entry => entry.body.includes('```ink'))
    const answer = answerOf(written)
    expect(answerOf({ body: bodyOf({ ...answer, text: 'P = (2 1 ; 1 -1)' }), marks: 3 })).toEqual({ ...answer, text: 'P = (2 1 ; 1 -1)', marks: 3 })
  })
})
