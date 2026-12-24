import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  fetchFolderChildrenBlock,
  invalidateFolderChildrenBlock,
} from '@/services/lego_blocks/integrations/folderChildrenCacheBlock'

export interface FolderTreeNodeBlock {
  /** Full vault path, e.g. `lifeblood_systems/sfdl`. Empty string = vault root. */
  path: string
  name: string
  depth: number
}

interface TreeState {
  expanded: Set<string>
  children: Map<string, string[]>
  loading: Set<string>
}

// Expansion lives outside the component on purpose. Something in the New Note
// panel remounts this picker on interaction (2026-07-31 — not yet root-caused),
// and component-local state meant every click collapsed the tree back to the
// selection, which read as "clicking is doing nothing". Module scope survives a
// remount and dies with the reload, which is the right lifetime for "which
// folders did I open" anyway.
const persistedTreeState: TreeState = {
  expanded: new Set<string>(),
  children: new Map<string, string[]>(),
  loading: new Set<string>(),
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name
}

/** Ancestors of a path, root-first: `a/b/c` -> ['a', 'a/b']. Used to open the
 *  tree down to the current selection on mount. */
function ancestorsOf(path: string): string[] {
  const segments = path.split('/').filter(Boolean)
  const result: string[] = []
  for (let index = 0; index < segments.length - 1; index += 1) {
    result.push(segments.slice(0, index + 1).join('/'))
  }
  return result
}

/** The vault's folders as a tree that is read as it is opened: its rows, and what a click on one does. */
export function useFolderTreeBlock(value: string, onChange: (path: string) => void, filter: string) {
  const [state, setStateRaw] = useState<TreeState>(() => ({
    expanded: new Set(persistedTreeState.expanded),
    children: new Map(persistedTreeState.children),
    loading: new Set(persistedTreeState.loading),
  }))

  // Mirror every update into module scope so the next mount starts where this
  // one left off.
  const setState = useCallback((update: (previous: TreeState) => TreeState) => {
    setStateRaw((previous) => {
      const next = update(previous)
      persistedTreeState.expanded = next.expanded
      persistedTreeState.children = next.children
      persistedTreeState.loading = next.loading
      return next
    })
  }, [])

  const loadChildren = useCallback(async (path: string) => {
    setState(previous => {
      if (previous.children.has(path) || previous.loading.has(path)) return previous
      const loading = new Set(previous.loading)
      loading.add(path)
      return { ...previous, loading }
    })

    const folders = await fetchFolderChildrenBlock(path)

    setState(previous => {
      const children = new Map(previous.children)
      children.set(path, folders)
      const loading = new Set(previous.loading)
      loading.delete(path)
      return { ...previous, children, loading }
    })
  }, [setState])

  // Open the tree down to the current selection on mount, so reopening the
  // browser lands where you left off instead of at the vault root.
  const didSeedRef = useRef(false)
  useEffect(() => {
    if (didSeedRef.current) return
    didSeedRef.current = true

    const toOpen = ['', ...ancestorsOf(value), ...(value ? [value] : [])]
    // Union, not replace — anything already open from a previous mount stays
    // open, so remounting cannot collapse the tree under you.
    setState(previous => ({ ...previous, expanded: new Set([...previous.expanded, ...toOpen]) }))
    for (const path of toOpen) void loadChildren(path)
  }, [value, loadChildren, setState])

  const toggleExpanded = useCallback((path: string) => {
    setState(previous => {
      const expanded = new Set(previous.expanded)
      if (expanded.has(path)) {
        expanded.delete(path)
      } else {
        expanded.add(path)
        if (!previous.children.has(path)) void loadChildren(path)
      }
      return { ...previous, expanded }
    })
  }, [loadChildren, setState])

  const handleSelect = useCallback((path: string) => {
    onChange(path)
    // Selecting also opens: you almost always want to see what's inside the
    // folder you just picked, and it saves a second click on the chevron.
    setState(previous => {
      if (previous.expanded.has(path)) return previous
      const expanded = new Set(previous.expanded)
      expanded.add(path)
      if (!previous.children.has(path)) void loadChildren(path)
      return { ...previous, expanded }
    })
  }, [loadChildren, onChange, setState])

  /** Makes a folder inside the chosen one and chooses it. Rejects when it could not be made. */
  const createFolder = useCallback(async (name: string) => {
    const target = joinPath(value, name)
    await getVaultFS().mkdir(target)

    // The parent's child list is cached; without this the folder we just made
    // would not appear until the TTL expired.
    invalidateFolderChildrenBlock(value)
    setState(previous => {
      const children = new Map(previous.children)
      children.delete(value)
      return { ...previous, children }
    })
    await loadChildren(value)

    return target
  }, [loadChildren, setState, value])

  const normalizedFilter = filter.trim().toLowerCase()

  // Flatten the open tree into rows. Filtering matches on the folder name and
  // keeps a row whose descendant matches, so typing never hides the path you
  // need to click through.
  const rows = useMemo(() => {
    const result: FolderTreeNodeBlock[] = []

    const walk = (parentPath: string, depth: number) => {
      const names = state.children.get(parentPath)
      if (!names) return
      for (const name of names) {
        const path = joinPath(parentPath, name)
        const selfMatches = !normalizedFilter || name.toLowerCase().includes(normalizedFilter)
        const isOpen = state.expanded.has(path)
        if (selfMatches) result.push({ path, name, depth })
        if (isOpen) walk(path, depth + 1)
      }
    }

    walk('', 0)
    return result
  }, [normalizedFilter, state])

  // Everything on the way down to the selection. Selecting deep in the tree was
  // hard to *see* — one dark row among many, with nothing tying it to the
  // folders above it, so clicking read as doing nothing. The ancestors get a
  // lighter treatment and the built path is spelled out above the tree.
  const ancestorSet = useMemo(() => new Set(ancestorsOf(value)), [value])

  return {
    rows, ancestorSet, normalizedFilter, toggleExpanded, handleSelect, createFolder,
    rootLoading: state.loading.has('') && !state.children.has(''),
    expanded: state.expanded,
    loading: state.loading,
  }
}
