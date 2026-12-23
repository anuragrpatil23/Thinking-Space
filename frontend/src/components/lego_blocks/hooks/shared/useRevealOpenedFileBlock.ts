import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

interface Listing { folders: string[]; loaded: boolean; error: string | null }

/**
 * A note opened from somewhere else (a link, ⌘K, another tab) is shown where it
 * lives: the folders down to it open, and its row comes into view.
 *
 * What was picked in the explorer itself is on screen already and moves nothing,
 * so a folder closed around the open note stays closed, also when it is closed
 * while the way down is still loading. The way down is walked
 * one listing at a time, and a folder that is not there is never opened: the
 * explorer would ask for it again and again.
 */
export function useRevealOpenedFileBlock({ openedPath, selectedFilePath, onOpened, nodes, expandedPaths, setExpandedPaths, treeRef }: {
  /** The note the page shows. */
  openedPath: string | null
  /** The file the explorer has as picked. */
  selectedFilePath: string | null
  onOpened: (path: string) => void
  nodes: Record<string, Listing | undefined>
  expandedPaths: string[]
  setExpandedPaths: Dispatch<SetStateAction<string[]>>
  treeRef: RefObject<HTMLElement | null>
}) {
  const [revealing, setRevealing] = useState<string | null>(null)
  // Folders on the way that were seen open: one of them closed again was closed by the person.
  const seenOpen = useRef(new Set<string>())
  const latest = useRef({ selectedFilePath, onOpened })
  latest.current = { selectedFilePath, onOpened }

  useEffect(() => {
    if (!openedPath) return
    seenOpen.current.clear()
    setRevealing(openedPath === latest.current.selectedFilePath ? null : openedPath)
    latest.current.onOpened(openedPath)
  }, [openedPath])

  useEffect(() => {
    if (!revealing) return
    const onTheWay: string[] = []
    let isThere = true
    for (const name of revealing.split('/').slice(0, -1)) {
      const parent = onTheWay[onTheWay.length - 1] ?? ''
      const listing = nodes[parent]
      if (!listing?.loaded) {
        isThere = false
        if (listing?.error) setRevealing(null)
        break
      }
      if (!listing.folders.includes(name)) {
        setRevealing(null)
        return
      }
      onTheWay.push(parent ? `${parent}/${name}` : name)
    }
    const closed = onTheWay.filter(path => !expandedPaths.includes(path))
    if (closed.some(path => seenOpen.current.has(path))) {
      setRevealing(null)
      return
    }
    for (const path of onTheWay) if (expandedPaths.includes(path)) seenOpen.current.add(path)
    if (closed.length > 0) {
      setExpandedPaths(paths => [...new Set([...paths, ...closed])])
      return
    }
    const folder = nodes[onTheWay[onTheWay.length - 1] ?? '']
    if (!isThere || !folder?.loaded) {
      if (folder?.error) setRevealing(null)
      return
    }
    setRevealing(null)
    const row = treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(revealing)}"]`)
    // The tree itself, or on a phone the box around it.
    const box = row && scrollParentBlock(row)
    if (!box) return
    const seen = box.getBoundingClientRect()
    const at = row.getBoundingClientRect()
    if (at.top < seen.top || at.bottom > seen.bottom) box.scrollTop += at.top - seen.top - (seen.height - at.height) / 2
  }, [expandedPaths, nodes, revealing, setExpandedPaths, treeRef])
}
