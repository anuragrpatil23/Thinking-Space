import { useCallback, useRef, useState } from 'react'

/** The file list's search where it folds into a ⌕: in compact view, on a phone, and in the calm header with a session's line. */
export function useExplorerSearchFoldBlock({ calmHeader, query, setQuery }: { calmHeader: boolean; query: string; setQuery: (query: string) => void }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const foldSearch = useCallback(() => {
    setQuery('')
    setSearchOpen(false)
  }, [setQuery])
  const toggleSearch = () => {
    // The calm header shows the field while there are words in it, opened or not
    if (searchOpen || (calmHeader && query)) { foldSearch(); return }
    setSearchOpen(true)
    if (calmHeader) window.requestAnimationFrame(() => searchInputRef.current?.focus())
  }
  return { searchOpen, searchInputRef, toggleSearch, foldSearch }
}
