import { useEffect, useState } from 'react'
import type { SearchLineBlock } from '@/services/lego_blocks/units/searchLineBlock'

/** A screen of results; the rest say their folder. */
const MOST = 12
/** After the results are drawn, and not between two keys. */
const REST_MS = 150
const NONE: ReadonlyMap<string, SearchLineBlock> = new Map()

/** The line that holds the words, for the first of these files. It comes after the results and never holds them up. */
export function useSearchLinesBlock(paths: string[], query: string, fromIndexOnly: boolean): ReadonlyMap<string, SearchLineBlock> {
  const [lines, setLines] = useState(NONE)
  const asked = paths.slice(0, MOST).join('\n')
  useEffect(() => {
    if (!asked) {
      setLines(NONE)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      void import('@/services/orchestrators/searchLinesOrch')
        .then(({ readSearchLinesOrch }) => readSearchLinesOrch(asked.split('\n'), query, fromIndexOnly))
        .then((next) => { if (!cancelled) setLines(next) })
        .catch(() => undefined)
    }, REST_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [asked, query, fromIndexOnly])
  return lines
}
