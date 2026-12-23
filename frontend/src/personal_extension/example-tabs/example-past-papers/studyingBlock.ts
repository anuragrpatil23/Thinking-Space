import { useMemo } from 'react'
import { toTabDayBlock } from '@/components/kit/UIKit'
import { useTabLogBlock, useTabRecordsBlock } from '@/components/kit/DataKit'
import { attempts, courses, papers, questions, topics } from './papersBlock'
import { planTonight, standingOf } from './planBlock'

/** Everything the pages read, for one exam. */
export function useStudyingBlock(wanted: string) {
  const exams = useTabRecordsBlock(courses)
  const subjects = useTabRecordsBlock(topics)
  const sheets = useTabRecordsBlock(papers)
  const lines = useTabLogBlock(questions)
  const tries = useTabRecordsBlock(attempts)
  const today = toTabDayBlock()
  return useMemo(() => {
    const parts = [exams, subjects, sheets, lines, tries]
    // The one the person chose, else the exam that comes next.
    const next = [...exams.records].sort((a, b) => Number((a.exam ?? '') < today) - Number((b.exam ?? '') < today) || (a.exam ?? '9').localeCompare(b.exam ?? '9'))
    const course = exams.records.find(entry => entry.id === wanted) ?? next[0]
    const mine = <T extends { course: string }>(all: T[]) => all.filter(entry => entry.course === course?.id)
    const own = {
      topics: mine(subjects.records).sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.title.localeCompare(b.title)),
      papers: mine(sheets.records).sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title)),
    }
    const inIt = new Set(own.papers.map(paper => paper.id))
    const asked = lines.rows.filter(question => inIt.has(question.paper)).sort((a, b) => a.paper.localeCompare(b.paper) || (a.number ?? 0) - (b.number ?? 0))
    const codes = new Set(asked.map(question => question.code))
    const tried = tries.records.filter(attempt => codes.has(attempt.question))
    return {
      today, course, courses: next, ...own, questions: asked, attempts: tried,
      standing: standingOf(own.topics, own.papers, asked, tried, today),
      plan: course ? planTonight({ course, ...own, questions: asked, attempts: tried, today }) : [],
      paperOf: (code: string) => own.papers.find(paper => paper.id === asked.find(question => question.code === code)?.paper),
      status: parts.some(part => part.status === 'error') ? 'error' as const : parts.some(part => part.status === 'loading') ? 'loading' as const : 'ready' as const,
      error: parts.map(part => part.error).find(Boolean) ?? null,
      unreadable: parts.flatMap(part => part.unreadable),
      reload: async () => { await Promise.all(parts.map(part => part.reload())) },
      save: { courses: exams, topics: subjects, papers: sheets, questions: lines, attempts: tries },
    }
  }, [exams, subjects, sheets, lines, tries, today, wanted])
}
export type Studying = ReturnType<typeof useStudyingBlock>
