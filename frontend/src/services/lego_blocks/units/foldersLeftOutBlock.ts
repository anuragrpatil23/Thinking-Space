// The window where the person ticks which folders are shown and searched (FoldersLeftOutDialogBlock): its rows and their ticks.

export interface FoldersLeftOutBlock {
  /** Not shown, but read (`hiddenFoldersBlock.ts`). */
  foldersHidden: string[]
  /** Shown, but never read (`vaultSyncExclusionsBlock.ts`). */
  foldersNotIndexed: string[]
}

const isIn = (folders: readonly string[], path: string) => folders.some(folder => path.startsWith(`${folder}/`))

/** The two ticks of a folder. What the folder around it is not, it cannot be either; its own choice comes back with that one's. */
export function waysOfFolderBlock({ foldersHidden, foldersNotIndexed }: FoldersLeftOutBlock, path: string) {
  const isShownByParent = !isIn(foldersHidden, path)
  const isSearchedByParent = !isIn(foldersNotIndexed, path)
  const isShown = isShownByParent && !foldersHidden.includes(path)
  return { isShownByParent, isSearchedByParent, isShown, isSearched: isShown && isSearchedByParent && !foldersNotIndexed.includes(path) }
}

export interface FolderToTickBlock {
  path: string
  name: string
  depth: number
  /** The folder it is in, where the list does not show that. */
  where?: string
  canOpen: boolean
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))
/** More than anybody ticks: a better word finds the rest. */
const MOST_FOUND = 100

/** The tree as far as it is open, or, with a word to find, every folder of that name. One left out that is no longer there stands last, to be taken off the list. */
export function foldersToTickBlock({ children, open, indexed, left, query }: {
  children: ReadonlyMap<string, string[]>
  open: ReadonlySet<string>
  /** The folders with notes in them, for the search: the tree knows only what was opened. */
  indexed: string[]
  left: FoldersLeftOutBlock | null
  query: string
}): FolderToTickBlock[] {
  const leftOut = left ? [...new Set([...left.foldersHidden, ...left.foldersNotIndexed])] : []
  const word = query.trim().toLowerCase()
  if (word) {
    const seen = [...children].flatMap(([parent, names]) => names.map(name => (parent ? `${parent}/${name}` : name)))
    return [...new Set([...seen, ...indexed, ...leftOut])]
      .filter(path => nameOf(path).toLowerCase().includes(word))
      .sort((a, b) => Number(nameOf(b).toLowerCase().startsWith(word)) - Number(nameOf(a).toLowerCase().startsWith(word)) || a.localeCompare(b))
      .slice(0, MOST_FOUND)
      .map(path => ({ path, name: nameOf(path), depth: 0, where: parentOf(path) || undefined, canOpen: false }))
  }
  const rows: FolderToTickBlock[] = []
  const walk = (parent: string, depth: number) => {
    for (const name of children.get(parent) ?? []) {
      const path = parent ? `${parent}/${name}` : name
      const inside = children.get(path)
      rows.push({ path, name, depth, canOpen: !inside || inside.length > 0 })
      if (open.has(path)) walk(path, depth + 1)
    }
  }
  walk('', 0)
  const gone = leftOut.filter(path => { const beside = children.get(parentOf(path)); return beside && !beside.includes(nameOf(path)) })
  return [...rows, ...gone.map(path => ({ path, name: path, depth: 0, where: 'not here any more', canOpen: false }))]
}
