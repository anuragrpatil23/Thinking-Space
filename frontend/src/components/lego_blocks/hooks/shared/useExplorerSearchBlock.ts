import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVaultSearchBlock } from '@/components/lego_blocks/hooks/units/useVaultSearchBlock'
import { setSearchHighlightQueryBlock } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { buildVaultSearchTreeBlock, vaultSearchTokensBlock, type VaultSearchTreeNode } from '@/services/lego_blocks/units/vaultSearchRankBlock'

/** Filter hits drawn in the tree; past this, ranking decides what shows. */
const SEARCH_TREE_LIMIT = 400
const EMPTY_SEARCH_LISTING: VaultSearchTreeNode = { folders: [], files: [] }

/** What is typed in the file list's filter, and which folders and files it leaves. `speaksForApp`: notes opened meanwhile light up its words. */
export function useExplorerSearchBlock(speaksForApp: boolean) {
  const [query, setQuery] = useState('')
  const normalizedQuery = query.trim().toLowerCase()
  // Filtering asks the shared vault search engine, which knows the whole vault
  // (not just folders opened so far) and ranks name > title > tags > folder >
  // content. Hits are laid out as a tree whose branches open on their own, so
  // every match is seen inside the folder it lives in.
  const filterActive = normalizedQuery.length > 0
  const searchRanking = useVaultSearchBlock(query, { limit: SEARCH_TREE_LIMIT })
  const searchTree = useMemo(
    () => (searchRanking ? buildVaultSearchTreeBlock(searchRanking.hits) : null),
    [searchRanking],
  )
  const searchTokens = useMemo(() => vaultSearchTokensBlock(query), [query])
  // Notes opened while filtering light up these words. The explorer that
  // owns app-wide refresh speaks for the app; skip the first, empty render
  // so mounting doesn't wipe words ⌘K just set.
  const lastPublishedQueryRef = useRef(normalizedQuery)
  useEffect(() => {
    if (!speaksForApp || lastPublishedQueryRef.current === normalizedQuery) return
    lastPublishedQueryRef.current = normalizedQuery
    setSearchHighlightQueryBlock(normalizedQuery || null)
  }, [speaksForApp, normalizedQuery])
  const searchHitPaths = useMemo(
    () => new Set(searchRanking?.hits.map(hit => hit.path) ?? []),
    [searchRanking],
  )
  // Branches the user folded while filtering; a new query unfolds everything.
  const [searchCollapsed, setSearchCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  useEffect(() => { setSearchCollapsed(new Set()) }, [normalizedQuery])

  /** At or under a folder that matched by name — shown whole, unfiltered. */
  const isInMatchedFolder = useCallback((path: string): boolean => {
    if (!searchTree || searchTree.matchedFolders.size === 0) return false
    let p = path
    while (p) {
      if (searchTree.matchedFolders.has(p)) return true
      const cut = p.lastIndexOf('/')
      p = cut > 0 ? p.slice(0, cut) : ''
    }
    return false
  }, [searchTree])

  /** The filtered listing for a folder, or null when it shows its real contents. */
  const searchListing = useCallback((path: string): VaultSearchTreeNode | null => {
    if (!filterActive || isInMatchedFolder(path)) return null
    return searchTree?.nodes.get(path) ?? EMPTY_SEARCH_LISTING
  }, [filterActive, isInMatchedFolder, searchTree])

  const pathMatchesSearch = useCallback(
    (path: string): boolean => !filterActive || searchHitPaths.has(path) || isInMatchedFolder(path),
    [filterActive, isInMatchedFolder, searchHitPaths],
  )

  /** Folds or unfolds a branch of the hits; the tree's own open folders stay as they are. */
  const foldSearchBranch = useCallback((path: string) => {
    setSearchCollapsed(prev => {
      const next = new Set(prev)
      if (!next.delete(path)) next.add(path)
      return next
    })
  }, [])

  return { query, setQuery, normalizedQuery, filterActive, searchRanking, searchTokens, searchCollapsed, foldSearchBranch, isInMatchedFolder, searchListing, pathMatchesSearch }
}
