import type { ExampleFileBlock, ExampleFilesBlock } from '@/components/kit/UIKit'
import { joinInkFencedBlock } from '@/components/kit/DocumentKit'
import { writeByHand } from './handwritingBlock'
import { SAMPLE_TOPICS, SAMPLE_YEARS, sampleLectures, samplePaper } from './samplePapersBlock'

// A made-up student with a linear algebra exam in nineteen days. They are good at row reduction,
// lose most of the marks on eigenvalues, and have not tried least squares once.

const NUMBER: Record<string, number> = { 'row-reduction': 1, 'vector-spaces': 2, 'linear-maps': 3, eigenvalues: 4, determinants: 5, 'inner-products': 6, 'least-squares': 7, 'eigenvalues-2': 8, proofs: 9 }

/** Topic, year, days ago, and the share of the marks they gave themselves. */
const TRIES: Array<[topic: string, year: number, ago: number, share: number]> = [
  ['row-reduction', 2017, 34, 0.6], ['row-reduction', 2018, 33, 0.72], ['row-reduction', 2020, 6, 0.92], ['row-reduction', 2021, 5, 0.93], ['row-reduction', 2022, 5, 0.94],
  ['vector-spaces', 2017, 32, 0.5], ['vector-spaces', 2018, 30, 0.56], ['vector-spaces', 2020, 14, 0.67], ['vector-spaces', 2019, 13, 1], ['vector-spaces', 2021, 4, 0.71],
  ['linear-maps', 2017, 29, 0.42], ['linear-maps', 2018, 27, 0.5], ['linear-maps', 2019, 12, 0.64], ['linear-maps', 2020, 11, 0.67], ['linear-maps', 2022, 4, 0.64],
  ['determinants', 2017, 26, 0.7], ['determinants', 2018, 25, 0.7], ['determinants', 2020, 6, 0.9], ['determinants', 2021, 6, 0.8],
  ['eigenvalues', 2018, 24, 0.18], ['eigenvalues', 2020, 13, 0.36], ['eigenvalues', 2021, 3, 0.27], ['eigenvalues-2', 2019, 12, 0.38],
  ['inner-products', 2017, 22, 0.43], ['inner-products', 2018, 20, 0.5], ['inner-products', 2020, 11, 0.58], ['inner-products', 2021, 2, 0.57],
  ['proofs', 2017, 19, 0.3], ['proofs', 2018, 18, 0.4], ['proofs', 2020, 2, 0.4],
]

const WRITTEN: Record<string, string> = {
  '2019-2': '(a) No. The zero vector is not in it, because 0 + 0 + 0 is not 1.\n\n(b) z = -x - y, so (1, 0, -1) and (0, 1, -1). Two vectors, and neither is a multiple of the other.',
  '2021-6': 'Took away the shadow on u but forgot the one on the second vector. The third pair is not at right angles.',
  '2020-9': 'Wrote av + bw = 0 and then did not know what to do to it.',
}

const daysBefore = (today: string, days: number) => new Date(Date.parse(`${today}T18:40:00Z`) - days * 86_400_000).toISOString()

const exampleFiles: ExampleFilesBlock = (today) => {
  const made = daysBefore(today, 40)
  const stamps = { created: made, updated: made }
  const papers = SAMPLE_YEARS.map((year, at) => ({ year, ...samplePaper(at) }))
  const files: ExampleFileBlock[] = [
    { path: 'courses/linear-algebra.md', fields: { title: 'Linear algebra', exam: daysBefore(today, -19).slice(0, 10), goal: 70, pass: 40, evening: 55, lectures: 'Lectures.pdf', id: 'linear-algebra', ...stamps } },
    { path: 'files/Lectures.pdf', bytes: sampleLectures() },
    ...SAMPLE_TOPICS.map((topic, at): ExampleFileBlock => ({ path: `topics/${topic.id}.md`, fields: { title: topic.title, course: 'linear-algebra', place: at + 1, id: topic.id, ...stamps }, body: topic.note })),
    ...papers.flatMap(({ year, bytes }): ExampleFileBlock[] => [
      { path: `files/Linear algebra ${year}.pdf`, bytes },
      { path: `papers/${year}.md`, fields: { title: `${year} paper`, course: 'linear-algebra', year, file: `Linear algebra ${year}.pdf`, kept: year === 2026, id: String(year), ...stamps } },
    ]),
    {
      path: 'questions.csv',
      columns: ['code', 'paper', 'number', 'name', 'text', 'marks', 'topic', 'page', 'lecture_page'],
      rows: papers.flatMap(({ year, questions }) => questions.map(question => [`${year}-${question.number}`, String(year), question.number, question.name, question.text, question.marks, question.topic, question.page, question.lecture])),
    },
  ]
  TRIES.forEach(([topic, year, ago, share], at) => {
    const code = `${year}-${NUMBER[topic]}`
    const question = papers.find(paper => paper.year === year)!.questions[NUMBER[topic] - 1]
    const when = daysBefore(today, ago)
    const id = `try-${String(at + 1).padStart(2, '0')}`
    // The one with the ink: right until the last step, where P and D have to go together.
    const ink = code === '2021-4'
      ? writeByHand([[40, 40, '(4 - λ)(3 - λ) - 2 = 0'], [40, 118, 'λ² - 7λ + 10 = 0'], [40, 196, '(λ - 5)(λ - 2) = 0'], [560, 196, 'λ = 5, λ = 2'], [40, 292, 'λ = 5'], [230, 292, '-x + 2y = 0'], [600, 292, 'v = (2, 1)'], [40, 370, 'λ = 2'], [230, 370, '2x + 2y = 0'], [600, 370, 'v = ?'], [40, 470, 'P = ?'], [280, 470, 'D = ?']], Date.parse(when))
      : []
    files.push({
      path: `attempts/${id}.md`,
      fields: { title: `${year}, question ${NUMBER[topic]}`, question: code, day: when.slice(0, 10), marks: Math.round(question.marks * share), how: 'written', id, created: when, updated: when },
      body: joinInkFencedBlock(WRITTEN[code] ?? '', ink),
    })
  })
  return files
}
export default exampleFiles
