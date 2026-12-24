import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { rankFuzzyItemsBlock } from '@/services/lego_blocks/units/fuzzySearchBlock'

export interface UseUniversalSearchBlockOptions<T> {
  items: T[]
  query: string
  getCandidates: (item: T) => string | string[]
  /** Which item it is: the mark stays on the one the keys stand on when others come in above it. */
  getKey?: (item: T) => string
  /** Optional additive rank boost (e.g. recency) — see rankFuzzyItemsBlock. */
  getBoost?: (item: T) => number
  limit?: number
  /** False when `items` arrive already ranked (e.g. from the vault search
   *  engine) — keep their order instead of re-ranking. */
  rank?: boolean
  onSelect: (item: T) => void
  allowCustomValue?: boolean
  onSelectCustomValue?: (value: string) => void
}

export interface UseUniversalSearchBlockResult<T> {
  filteredItems: T[]
  highlightIndex: number
  setHighlightIndex: (index: number) => void
  selectItem: (item: T) => void
  selectHighlighted: () => boolean
  moveHighlightUp: () => void
  moveHighlightDown: () => void
  /**
   * Convenience: handles ArrowUp/ArrowDown/Enter. Returns true if the event was consumed,
   * letting callers fall through (e.g. for Escape) when false.
   */
  handleKeyboardNav: (e: React.KeyboardEvent) => boolean
}

export function useUniversalSearchBlock<T>({
  items,
  query,
  getCandidates,
  getKey,
  getBoost,
  limit = 50,
  rank = true,
  onSelect,
  allowCustomValue,
  onSelectCustomValue,
}: UseUniversalSearchBlockOptions<T>): UseUniversalSearchBlockResult<T> {
  const [highlightIndex, setHighlightIndex] = useState(-1)

  const filteredItems = useMemo<T[]>(() => {
    const trimmed = query.trim()
    if (!trimmed || !rank) return items.slice(0, limit)
    const ranked = rankFuzzyItemsBlock<T>({
      items,
      query: trimmed,
      limit,
      getCandidates,
      getBoost,
    })
    return ranked.map(r => r.item)
  }, [items, query, limit, rank, getCandidates, getBoost])

  /** How things stood after the last look, to tell what changed: the words, the results, or the mark by hand. */
  const last = useRef({ query, count: -1, index: -1, key: null as string | null })
  useEffect(() => {
    const was = last.current
    const count = filteredItems.length
    const inRange = highlightIndex < count ? highlightIndex : 0
    const next = () => {
      if (count === 0) return -1
      // Other words, other results: the third of them is not the third there was.
      if (query !== was.query) return 0
      if (highlightIndex !== was.index) return inRange
      if (highlightIndex < 0) return count === was.count ? -1 : 0
      const at = getKey && was.key !== null && highlightIndex > 0 ? filteredItems.findIndex(item => getKey(item) === was.key) : -1
      return at >= 0 ? at : inRange
    }
    const index = next()
    const item = filteredItems[index]
    last.current = { query, count, index, key: item !== undefined && getKey ? getKey(item) : null }
    if (index !== highlightIndex) setHighlightIndex(index)
  }, [filteredItems, getKey, highlightIndex, query])

  const selectItem = useCallback(
    (item: T) => {
      onSelect(item)
    },
    [onSelect],
  )

  const moveHighlightUp = useCallback(() => {
    setHighlightIndex(prev => {
      if (filteredItems.length === 0) return -1
      const next = prev - 1
      return next < 0 ? filteredItems.length - 1 : next
    })
  }, [filteredItems.length])

  const moveHighlightDown = useCallback(() => {
    setHighlightIndex(prev => {
      if (filteredItems.length === 0) return -1
      const next = prev + 1
      return next >= filteredItems.length ? 0 : next
    })
  }, [filteredItems.length])

  const selectHighlighted = useCallback((): boolean => {
    if (highlightIndex >= 0 && highlightIndex < filteredItems.length) {
      selectItem(filteredItems[highlightIndex])
      return true
    }
    if (allowCustomValue) {
      const trimmed = query.trim()
      if (trimmed) {
        onSelectCustomValue?.(trimmed)
        return true
      }
    }
    return false
  }, [allowCustomValue, filteredItems, highlightIndex, onSelectCustomValue, query, selectItem])

  const handleKeyboardNav = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        moveHighlightDown()
        return true
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        moveHighlightUp()
        return true
      }
      if (e.key === 'Enter') {
        const handled = selectHighlighted()
        if (handled) e.preventDefault()
        return handled
      }
      return false
    },
    [moveHighlightDown, moveHighlightUp, selectHighlighted],
  )

  return {
    filteredItems,
    highlightIndex,
    setHighlightIndex,
    selectItem,
    selectHighlighted,
    moveHighlightUp,
    moveHighlightDown,
    handleKeyboardNav,
  }
}
