import { useCallback, useEffect, useState } from 'react'
import { normalizeSegments } from '@/services/lego_blocks/units/recentFoldersBlock'
import { fetchFolderChildrenBlock } from '@/services/lego_blocks/integrations/folderChildrenCacheBlock'

interface Level {
  options: string[]
  selected: string | null
}

function getSelectedSegments(levels: Level[]): string[] {
  return levels.filter(level => level.selected).map(level => level.selected!)
}

/** A folder chosen one level at a time, and the new folders typed after it. `onChange` gets the whole path. */
export function useCascadingFoldersBlock(defaultPath: string[] | undefined, onChange: (path: string) => void) {
  const [levels, setLevels] = useState<Level[]>([])
  const [customSegments, setCustomSegments] = useState<string[]>([])
  const [customDraft, setCustomDraft] = useState('')
  const [hasChildren, setHasChildren] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const emitChange = useCallback((segments: string[]) => {
    onChange(normalizeSegments(segments).join('/'))
  }, [onChange])

  const hydrateFromSegments = useCallback(async (segmentsInput: string[]) => {
    const defaultBaseSegments = normalizeSegments(segmentsInput)
    const rootChildren = await fetchFolderChildrenBlock('')
    const nextLevels: Level[] = [{ options: rootChildren, selected: null }]

    let firstMissingIndex = -1
    let nextHasChildren = false

    for (let i = 0; i < defaultBaseSegments.length; i += 1) {
      const segment = defaultBaseSegments[i]
      if (!nextLevels[i] || !nextLevels[i].options.includes(segment)) {
        firstMissingIndex = i
        break
      }

      nextLevels[i].selected = segment
      const pathSoFar = defaultBaseSegments.slice(0, i + 1).join('/')
      const children = await fetchFolderChildrenBlock(pathSoFar)

      if (children.length > 0 && i < defaultBaseSegments.length - 1) {
        nextLevels.push({ options: children, selected: null })
      } else if (i === defaultBaseSegments.length - 1) {
        nextHasChildren = children.length > 0
      }
    }

    const fallbackSegments = firstMissingIndex >= 0
      ? defaultBaseSegments.slice(firstMissingIndex).filter(Boolean)
      : []

    const selectedSegments = getSelectedSegments(nextLevels)
    const baseSegments = [...selectedSegments, ...fallbackSegments]

    setCustomSegments(fallbackSegments)
    setCustomDraft('')
    setHasChildren(nextHasChildren)
    setExpanded(false)
    setLevels(nextLevels)

    if (baseSegments.length > 0 || defaultBaseSegments.length > 0) {
      emitChange(baseSegments)
    }
  }, [emitChange])

  useEffect(() => {
    let cancelled = false

    void (async () => {
      if (cancelled) return
      await hydrateFromSegments(defaultPath ?? [])
    })()

    return () => {
      cancelled = true
    }
    // Initialize from incoming default path.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSelect = useCallback(async (levelIndex: number, value: string) => {
    const updated = levels.slice(0, levelIndex + 1).map((level, index) => (
      index === levelIndex ? { ...level, selected: value } : level
    ))
    const selectedSegments = getSelectedSegments(updated)

    setLevels(updated)
    setCustomSegments([])
    setCustomDraft('')
    setExpanded(false)
    setHasChildren(false)

    const children = await fetchFolderChildrenBlock(selectedSegments.join('/'))
    setHasChildren(children.length > 0)
    emitChange(selectedSegments)
  }, [emitChange, levels])

  const handleExpand = useCallback(async () => {
    const selectedSegments = getSelectedSegments(levels)
    if (selectedSegments.length === 0) return

    setExpanded(true)
    const children = await fetchFolderChildrenBlock(selectedSegments.join('/'))
    if (children.length > 0) {
      setLevels(prev => [
        ...prev,
        { options: children, selected: null },
      ])
    }
  }, [levels])

  const handleAppendCustomSegments = useCallback(() => {
    const nextSegments = normalizeSegments([customDraft])
    if (nextSegments.length === 0) return

    const merged = [...customSegments, ...nextSegments]
    setCustomSegments(merged)
    emitChange([...getSelectedSegments(levels), ...merged])
    setCustomDraft('')
    setExpanded(false)
    setHasChildren(false)
  }, [customDraft, customSegments, emitChange, levels])

  const lastLevelHasSelection = levels.length > 0 && levels[levels.length - 1].selected !== null
  return {
    levels, customSegments, customDraft, setCustomDraft,
    destinationPath: [...getSelectedSegments(levels), ...customSegments].join('/'),
    showGoDeeper: customSegments.length === 0 && hasChildren && lastLevelHasSelection && !expanded,
    handleSelect, handleExpand, handleAppendCustomSegments, hydrateFromSegments,
  }
}
