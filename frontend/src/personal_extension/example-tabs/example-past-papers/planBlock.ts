import type { Attempt, Course, Paper, Question, Topic } from './papersBlock'

// What to do tonight, and where the person would stand if they sat the exam today. Worked out
// from the papers and from the marks they gave themselves, the same on every device: nothing here
// is kept, and no AI is asked. Every number shown can be explained in one sentence.

const DAY = 86_400_000
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY)

/** Half as much weight for every month that has gone by since. */
const HALF_LIFE = 30
/** What one evening on a question is thought to win back of the marks it is about. A guess, and said to be one. */
const ONE_EVENING = 0.5
/** The share of the marks from which a question counts as known. */
const KNOWN = 0.8
/** How long to leave a question alone after knowing it once, twice, three times… */
const LEAVE_FOR = [7, 14, 28, 56]
/** Too soon to try the same question again: it would test last night, not the topic. */
const TOO_SOON = 3

const marked = (attempt: Attempt) => attempt.marks !== null
const inOrder = (a: Attempt, b: Attempt) => (a.day ?? '').localeCompare(b.day ?? '') || a.created.localeCompare(b.created)

/** Every try at a question that was marked, oldest first. */
export const triesOf = (code: string, attempts: Attempt[]) => attempts.filter(attempt => attempt.question === code && marked(attempt)).sort(inOrder)

const shareOf = (attempt: Attempt, question: Question) => Math.max(0, Math.min(1, (attempt.marks ?? 0) / Math.max(1, question.marks ?? 0)))

/** Of the marks a topic is worth, the share the person gets: their last try at each question, newer ones counting more. Null when they never tried it. */
export function ableOf(topic: string, questions: Question[], attempts: Attempt[], today: string): number | null {
  let got = 0
  let of = 0
  for (const question of questions) {
    if (question.topic !== topic || !question.marks) continue
    const last = triesOf(question.code, attempts).pop()
    if (!last) continue
    const weight = question.marks * 0.5 ** (Math.max(0, daysBetween(last.day ?? today, today)) / HALF_LIFE)
    got += weight * shareOf(last, question)
    of += weight
  }
  return of > 0 ? got / of : null
}

export interface TopicStanding {
  topic: Topic
  /** Marks a year, from the oldest paper to the newest. */
  years: Array<{ paper: Paper; marks: number; questions: Question[] }>
  /** Marks in a normal paper. */
  worth: number
  able: number | null
}

export interface Standing {
  topics: TopicStanding[]
  /** Percent, if they sat it today. What was never tried counts for nothing. Null before the first try. */
  score: number | null
  /** How many different questions that is worked out from. */
  tried: number
}

export function standingOf(topics: Topic[], papers: Paper[], questions: Question[], attempts: Attempt[], today: string): Standing {
  const years = [...papers].sort((a, b) => (a.year ?? 0) - (b.year ?? 0))
  const each = topics.map((topic): TopicStanding => {
    const mine = questions.filter(question => question.topic === topic.id)
    const byYear = years.map((paper) => {
      const asked = mine.filter(question => question.paper === paper.id)
      return { paper, questions: asked, marks: asked.reduce((sum, question) => sum + (question.marks ?? 0), 0) }
    })
    return { topic, years: byYear, worth: years.length ? byYear.reduce((sum, year) => sum + year.marks, 0) / years.length : 0, able: ableOf(topic.id, mine, attempts, today) }
  })
  const all = each.reduce((sum, topic) => sum + topic.worth, 0)
  const tried = questions.filter(question => triesOf(question.code, attempts).length > 0).length
  return {
    topics: each,
    score: tried > 0 && all > 0 ? Math.round((100 * each.reduce((sum, topic) => sum + topic.worth * (topic.able ?? 0), 0)) / all) : null,
    tried,
  }
}

/** Two minutes a mark: a little slower than the exam, which is what practice is. */
export const minutesFor = (question: Question) => Math.max(5, Math.round(((question.marks ?? 5) * 2) / 5) * 5)

export interface Job {
  question: Question
  /** `new`: never tried. `again`: tried, and marks were lost. `recall`: known once; is it still? */
  kind: 'new' | 'again' | 'recall'
  minutes: number
  /** The marks it is likely to bring, in an exam. */
  gain: number
  topic: TopicStanding
  last?: Attempt
}

/** Questions known the last time, whose turn it is to be asked again. The longest overdue first. */
function toRecall(questions: Question[], attempts: Attempt[], today: string) {
  return questions.flatMap((question) => {
    const tries = triesOf(question.code, attempts)
    const last = tries[tries.length - 1]
    if (!last || shareOf(last, question) < KNOWN) return []
    let known = 0
    for (let at = tries.length - 1; at >= 0 && shareOf(tries[at], question) >= KNOWN; at -= 1) known += 1
    const wait = LEAVE_FOR[Math.min(known, LEAVE_FOR.length) - 1]
    const gone = daysBetween(last.day ?? today, today)
    return gone >= wait ? [{ question, last, late: gone / wait }] : []
  }).sort((a, b) => b.late - a.late || a.question.code.localeCompare(b.question.code))
}

/**
 * The evening's questions. One from a topic at most, those that are likely to bring the most
 * marks for the time they take, until the evening is full; and one thing known before, to see
 * whether it stuck.
 *
 * It looks only at tries from before today, so the list does not change under the person while
 * they work through it.
 */
export function planTonight({ course, topics, papers, questions, attempts, today }: { course: Course; topics: Topic[]; papers: Paper[]; questions: Question[]; attempts: Attempt[]; today: string }): Job[] {
  if (course.exam && course.exam < today) return []
  const before = attempts.filter(attempt => (attempt.day ?? '') < today)
  const open = new Set(papers.filter(paper => !paper.kept).map(paper => paper.id))
  const usable = questions.filter(question => open.has(question.paper) && (question.marks ?? 0) > 0)
  const standing = standingOf(topics, papers, questions, before, today)
  const yearOf = (question: Question) => papers.find(paper => paper.id === question.paper)?.year ?? 0

  const best = standing.topics.flatMap((topic): Job[] => {
    const jobs = usable.filter(question => question.topic === topic.topic.id).flatMap((question): Job[] => {
      const last = triesOf(question.code, before).pop()
      if (last && (shareOf(last, question) >= KNOWN || daysBetween(last.day ?? today, today) < TOO_SOON)) return []
      const lost = 1 - (topic.able ?? 0)
      // A question seen before teaches less than one that is new.
      const gain = Math.min(question.marks ?? 0, topic.worth) * lost * ONE_EVENING * (last ? 0.7 : 1)
      return [{ question, kind: last ? 'again' : 'new', minutes: minutesFor(question), gain, topic, last }]
    })
    return jobs.sort((a, b) => b.gain - a.gain || yearOf(b.question) - yearOf(a.question) || a.question.code.localeCompare(b.question.code)).slice(0, 1)
  }).sort((a, b) => b.gain / b.minutes - a.gain / a.minutes || b.gain - a.gain)

  const evening = course.evening || 60
  const recall = toRecall(usable, before, today)[0]
  const recallJob: Job[] = recall ? [{
    question: recall.question, kind: 'recall', last: recall.last, minutes: 5,
    gain: (recall.question.marks ?? 0) * 0.15, topic: standing.topics.find(entry => entry.topic.id === recall.question.topic) ?? standing.topics[0],
  }] : []

  const picked: Job[] = []
  let left = evening - (recallJob.length ? 5 : 0)
  for (const job of best) {
    // The first one always goes in: an evening shorter than any question is still an evening.
    if (picked.length > 0 && job.minutes > left) continue
    if (job.gain < 0.5) continue
    picked.push(job)
    left -= job.minutes
  }
  return [...picked.sort((a, b) => b.gain - a.gain), ...recallJob]
}

/** The biggest topic an evening would be wasted on: worth a lot, and nearly all of it is there already. */
export function leaveAlone(standing: Standing): TopicStanding | null {
  return standing.topics.filter(topic => (topic.able ?? 0) >= 0.85).sort((a, b) => b.worth - a.worth)[0] ?? null
}

/** What changed over the years, when it changed enough to say so. */
export function changesOf(standing: Standing): Array<{ topic: Topic; from: number; to: number }> {
  return standing.topics.flatMap(({ topic, years }) => {
    if (years.length < 6) return []
    const mean = (part: typeof years) => part.reduce((sum, year) => sum + year.marks, 0) / part.length
    const from = mean(years.slice(0, 3))
    const to = mean(years.slice(-3))
    return Math.abs(to - from) >= 2.5 && Math.abs(to - from) / Math.max(1, from) >= 0.15 ? [{ topic, from: years[0].marks, to: years[years.length - 1].marks }] : []
  }).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
}

/** Evenings with at least one try, of the last seven, today included. */
export function weekOf(attempts: Attempt[], today: string) {
  const week = attempts.filter(attempt => attempt.day && daysBetween(attempt.day, today) >= 0 && daysBetween(attempt.day, today) < 7)
  return { evenings: new Set(week.map(attempt => attempt.day)).size, tries: week.filter(marked).length, byHand: week.filter(attempt => attempt.body.includes('```ink')).length }
}
