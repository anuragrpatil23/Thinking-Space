import { useMemo } from 'react'
import { useTabLogBlock, useTabRecordsBlock } from '@/components/kit/DataKit'
import { byName, chapters, claims, inStudy, interviews, passages, themes, type Interview } from './interviewsBlock'

/** Everything the pages read, with whoever is out already left out. */
export function useStudyBlock() {
  const people = useTabRecordsBlock(interviews)
  const themeSet = useTabRecordsBlock(themes)
  const marks = useTabLogBlock(passages)
  const writing = useTabRecordsBlock(chapters)
  const links = useTabLogBlock(claims)
  return useMemo(() => {
    const everyone: Interview[] = [...people.records].sort(byName)
    const inside = everyone.filter(inStudy)
    const ids = new Set(inside.map(person => person.id))
    const parts = [people, themeSet, marks, writing, links]
    return {
      everyone,
      people: inside,
      // In the order they were made: a theme keeps its place when it is edited.
      themes: [...themeSet.records].sort((a, b) => a.created.localeCompare(b.created) || byName(a, b)),
      passages: marks.rows,
      waiting: marks.rows.filter(passage => passage.state === 'proposed' && ids.has(passage.interview)),
      chapters: [...writing.records].sort(byName),
      claims: links.rows,
      status: parts.some(part => part.status === 'error') ? 'error' as const : parts.some(part => part.status === 'loading') ? 'loading' as const : 'ready' as const,
      error: parts.map(part => part.error).find(Boolean) ?? null,
      unreadable: parts.flatMap(part => part.unreadable),
      reload: async () => { await Promise.all(parts.map(part => part.reload())) },
      save: { people, themes: themeSet, passages: marks, chapters: writing, claims: links },
    }
  }, [people, themeSet, marks, writing, links])
}
export type Study = ReturnType<typeof useStudyBlock>
