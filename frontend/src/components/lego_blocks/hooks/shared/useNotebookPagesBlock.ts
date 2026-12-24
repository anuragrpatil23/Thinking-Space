import { useCallback, useEffect, useRef, useState } from 'react'
import { isSameOrChildPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import type { NotebookEntry } from '@/components/lego_blocks/hooks/shared/useNotebookEntriesBlock'

/** All pages in one scroll with a list beside it, or one page picked from a grid. */
export type NotebookTocViewMode = 'list' | 'grid'

/** Which page of an open notebook the person is on, and every way of going to
    another: the contents, Page Up and Down, scrolling, a link in a page. */
export function useNotebookPagesBlock({ folderPath, entries, fileEntries, onOpenFile }: {
  folderPath: string
  entries: NotebookEntry[]
  /** The pages of `entries`, in reading order. */
  fileEntries: NotebookEntry[]
  onOpenFile: (path: string) => void
}) {
  const [activePagePath, setActivePagePath] = useState<string | null>(null)
  const [selectedPagePath, setSelectedPagePath] = useState<string | null>(null)
  const [tocViewMode, setTocViewMode] = useState<NotebookTocViewMode>('list')
  const scrollAreaRef = useRef<HTMLDivElement | null>(null)
  const pageRefsMap = useRef<Map<string, HTMLDivElement>>(new Map())

  const showSinglePage = tocViewMode === 'grid' || selectedPagePath !== null
  const displayPath = selectedPagePath ?? activePagePath ?? fileEntries[0]?.path ?? null

  // Track which page is visible via IntersectionObserver (scroll-all mode)
  useEffect(() => {
    if (showSinglePage) return
    const scrollArea = scrollAreaRef.current
    if (!scrollArea || fileEntries.length === 0) return

    const observer = new IntersectionObserver(
      (ioEntries) => {
        let topPath: string | null = null
        let topY = Infinity
        for (const ioEntry of ioEntries) {
          if (!ioEntry.isIntersecting) continue
          const path = ioEntry.target.getAttribute('data-notebook-path')
          if (!path) continue
          const y = ioEntry.boundingClientRect.top
          if (y < topY) {
            topY = y
            topPath = path
          }
        }
        if (topPath) setActivePagePath(topPath)
      },
      { root: scrollArea, threshold: 0.05 },
    )

    for (const [, el] of pageRefsMap.current) observer.observe(el)
    return () => observer.disconnect()
  }, [fileEntries.length, entries, showSinglePage])

  const scrollToPage = useCallback((path: string) => {
    const el = pageRefsMap.current.get(path)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleSelectPage = useCallback((path: string) => {
    if (tocViewMode === 'grid') {
      setSelectedPagePath(path)
      setActivePagePath(path)
    } else {
      // List mode: scroll to page in scroll-all view
      if (selectedPagePath === null) {
        // Set active so windowed rendering mounts pages around target
        setActivePagePath(path)
        // Scroll after a tick to let the window re-render around the target
        requestAnimationFrame(() => {
          setTimeout(() => {
            const el = pageRefsMap.current.get(path)
            if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' })
          }, 50)
        })
      } else {
        setSelectedPagePath(path)
        setActivePagePath(path)
      }
    }
  }, [tocViewMode, selectedPagePath])

  const handleViewModeChange = useCallback((mode: NotebookTocViewMode) => {
    setTocViewMode(mode)
    if (mode === 'grid' && !selectedPagePath && fileEntries.length > 0) {
      const initial = activePagePath ?? fileEntries[0]?.path
      if (initial) {
        setSelectedPagePath(initial)
        setActivePagePath(initial)
      }
    }
    if (mode === 'list') {
      setSelectedPagePath(null)
    }
  }, [activePagePath, fileEntries, selectedPagePath])

  // Keyboard navigation
  useEffect(() => {
    const scrollArea = scrollAreaRef.current
    if (!scrollArea || fileEntries.length === 0) return

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'PageDown' && e.key !== 'PageUp') return
      e.preventDefault()

      const currentPath = displayPath
      const currentIdx = currentPath
        ? fileEntries.findIndex((f) => f.path === currentPath)
        : -1

      let nextIdx: number
      if (e.key === 'PageDown') {
        nextIdx = currentIdx < fileEntries.length - 1 ? currentIdx + 1 : currentIdx
      } else {
        nextIdx = currentIdx > 0 ? currentIdx - 1 : 0
      }

      const nextPath = fileEntries[nextIdx]?.path
      if (nextPath) {
        if (showSinglePage) {
          setSelectedPagePath(nextPath)
          setActivePagePath(nextPath)
        } else {
          const el = pageRefsMap.current.get(nextPath)
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }
    }

    scrollArea.addEventListener('keydown', handleKeyDown)
    return () => scrollArea.removeEventListener('keydown', handleKeyDown)
  }, [displayPath, fileEntries, showSinglePage])

  const handleDocumentOpenPath = useCallback((path: string) => {
    if (isSameOrChildPathBlock(path, folderPath)) {
      setSelectedPagePath(path)
      setActivePagePath(path)
    } else {
      onOpenFile(path)
    }
  }, [folderPath, onOpenFile])

  return {
    activePagePath, displayPath, showSinglePage, tocViewMode, scrollAreaRef, pageRefsMap,
    scrollToPage, handleSelectPage, handleViewModeChange, handleDocumentOpenPath,
  }
}
