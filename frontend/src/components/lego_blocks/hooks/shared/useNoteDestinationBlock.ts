// The folder a note on New Note goes to, and the folders offered for it.
//
// A destination is put together, not stored: a base (a project's folder, or any
// folder picked by hand) and under it the folder of the note's kind. Choosing one
// is all this does; moving a note that is already there is the composer's.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { addRecentFolderBlock } from '@/services/lego_blocks/units/recentFoldersBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import {
  BROWSED_DESTINATIONS_KEY_BLOCK,
  BROWSED_DESTINATIONS_LIMIT_BLOCK,
  DEFAULT_BASE_PATH_BLOCK,
  DESTINATION_RECENTS_KEY_BLOCK,
  clearLegacyQuickDestinationsBlock,
  normalizeSegmentsBlock,
  projectDestinationsBlock,
  projectForSegmentsBlock,
  readBrowsedDestinationsBlock,
  readDestinationUsageCountsBlock,
  readLegacyQuickDestinationsBlock,
  readRecentDestinationsBlock,
  topUsedDestinationsBlock,
  unreachableQuickDestinationPathsBlock,
  withSuffixBlock,
  withoutSuffixBlock,
  writeDestinationUsageCountsBlock,
} from '@/services/lego_blocks/units/noteDestinationsBlock'
import {
  readNewThoughtQuickDestinationsPreferenceOrch,
  setNewThoughtQuickDestinationsPreferenceOrch,
} from '@/services/orchestrators/vaultUiPreferencesOrch'

export type NoteDestinationBlock = ReturnType<typeof useNoteDestinationBlock>

/** `firstKindFolder`: that of the kind the page opens with. `firstFolder`: the whole folder, when it opens on a note that is there. */
export function useNoteDestinationBlock(firstKindFolder: string | null, firstFolder: string[] | null = null) {
  // Empty: no project chosen, so a thought goes to `thoughts/` at the vault's root.
  const [base, setBase] = useState<string[]>(() => (firstFolder ? withoutSuffixBlock(firstFolder, normalizeSegmentsBlock(firstKindFolder)) : DEFAULT_BASE_PATH_BLOCK))
  /** The folder of the note's kind, under the base; empty for a folder picked by hand. */
  const [kindFolder, setKindFolder] = useState<string[]>(() => {
    const kind = normalizeSegmentsBlock(firstKindFolder)
    return firstFolder && withoutSuffixBlock(firstFolder, kind).length === firstFolder.length ? [] : kind
  })
  const segments = useMemo(() => withSuffixBlock(base, kindFolder), [base, kindFolder])

  /** Where notes go usually, while one stands in a folder asked for just for it (`visited`). Another folder picked meanwhile is the usual one from then on. */
  const usualRef = useRef<{ base: string[]; kindFolder: string[]; visited: string } | null>(null)
  /** The folder of the next new note: `where` for that one only, null for the usual one, nothing for this one. Nothing changes before `go`. */
  const forNewNote = (where?: string | null) => {
    const here = { base, kindFolder }
    const usual = usualRef.current?.visited === segments.join('/') ? usualRef.current : here
    const next = where ? { base: normalizeSegmentsBlock(where), kindFolder: [] } : where === null ? usual : here
    const folder = withSuffixBlock(next.base, next.kindFolder).join('/')
    const go = () => {
      if (where !== undefined) usualRef.current = where ? { base: usual.base, kindFolder: usual.kindFolder, visited: folder } : null
      setBase(next.base)
      setKindFolder(next.kindFolder)
    }
    return { folder, go }
  }

  // The person's own projects, as set up in Settings.
  const { projects: allProjects, loading: projectsLoading } = useProjectsBlock()
  const projects = useMemo(() => projectDestinationsBlock(allProjects), [allProjects])
  // From the path, never stored beside it: a folder deep inside a project still names that project.
  const activeProjectKey = useMemo(
    () => projectForSegmentsBlock(projects, base)?.key ?? null,
    [base, projects],
  )

  // In state, not read while drawing: the lists move the moment something is picked.
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>(readDestinationUsageCountsBlock)
  const [recent, setRecent] = useState<string[]>(readRecentDestinationsBlock)
  const [browsed, setBrowsed] = useState<string[]>(readBrowsedDestinationsBlock)
  const mostUsed = useMemo(() => topUsedDestinationsBlock(usageCounts, 5), [usageCounts])

  /** Counts a save, not a choice: counted at every click, Recent fills with the
   *  folders passed through and re-sorts under the pointer. */
  const rememberUse = useCallback((used: string[]) => {
    const normalized = normalizeSegmentsBlock(used)
    if (normalized.length === 0) return
    addRecentFolderBlock(DESTINATION_RECENTS_KEY_BLOCK, normalized)
    setRecent(readRecentDestinationsBlock())
    setUsageCounts((previous) => {
      const key = normalized.join('/')
      const next = { ...previous, [key]: (previous[key] ?? 0) + 1 }
      writeDestinationUsageCountsBlock(next)
      return next
    })
  }, [])

  /** The folder chosen now, as one gone looking for. Once per pick, for the same reason. */
  const rememberBrowsed = useCallback(() => {
    if (segments.length === 0) return
    addRecentFolderBlock(BROWSED_DESTINATIONS_KEY_BLOCK, segments, BROWSED_DESTINATIONS_LIMIT_BLOCK)
    setBrowsed(readBrowsedDestinationsBlock())
  }, [segments])

  // Quick destinations were whole paths saved by hand, retired 2026-08-19. The ones
  // a project and a kind cannot make (a folder deeper inside a project) go to the
  // picked folders, so no choice of a person is dropped unsaid. Waits for the
  // projects: until they are there, every path looks like one of those.
  const quickRetiredRef = useRef(false)
  useEffect(() => {
    if (projectsLoading || quickRetiredRef.current) return
    quickRetiredRef.current = true
    let cancelled = false
    void (async () => {
      let stored: Array<{ pathSegments: string[] }> = []
      try {
        stored = await readNewThoughtQuickDestinationsPreferenceOrch()
      } catch {
        // Vault preferences unavailable: the old key on the device is asked instead.
      }
      if (stored.length === 0) stored = readLegacyQuickDestinationsBlock()
      if (cancelled || stored.length === 0) return
      for (const path of unreachableQuickDestinationPathsBlock(stored, projects)) {
        addRecentFolderBlock(BROWSED_DESTINATIONS_KEY_BLOCK, normalizeSegmentsBlock(path), BROWSED_DESTINATIONS_LIMIT_BLOCK)
      }
      setBrowsed(readBrowsedDestinationsBlock())
      clearLegacyQuickDestinationsBlock()
      try {
        await setNewThoughtQuickDestinationsPreferenceOrch([])
      } catch {
        // The list stays, and nothing else reads it.
      }
    })()
    return () => { cancelled = true }
  }, [projects, projectsLoading])

  return {
    path: segments.join('/'),
    segments,
    base,
    /** The folder of the note's kind under another base. */
    under: (otherBase: string[]) => withSuffixBlock(otherBase, kindFolder),
    /** Another base. One picked by hand is the whole folder; under a project the kind keeps its own. */
    setBase: useCallback((next: string[], byHand: boolean) => {
      setBase(next)
      if (byHand) setKindFolder([])
    }, []),
    setKindFolder,
    forNewNote,
    projects,
    activeProjectKey,
    recent,
    browsed,
    mostUsed,
    rememberUse,
    rememberBrowsed,
  }
}
