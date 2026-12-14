/* While someone is picking a folder, two thin guides say which rows belong
   together: the level being picked from, and the one above it. */

const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

/** The folders whose contents get a guide, given the folder last clicked. */
export function guidedFoldersBlock(picked: string, pickedIsOpen: boolean): string[] {
  const level = pickedIsOpen ? picked : parentOf(picked)
  return [parentOf(level), level].filter((folder, i, all) => folder !== '' && all.indexOf(folder) === i)
}

/** Depths, in the tree, of the guided folders a row sits inside. */
export function guideDepthsBlock(guided: readonly string[], rowPath: string): number[] {
  return guided.filter((folder) => rowPath.startsWith(`${folder}/`)).map((folder) => folder.split('/').length - 1)
}

/** The one folder whose contents are numbered: the one the person is in. A
 *  folder with a single thing in it (a book in its own folder) has nothing to
 *  number, so the list it sits in keeps its numbers. Null at the top of the
 *  vault, and where a `_map.md` numbers the files itself. */
export function numberedFolderBlock(
  picked: string | null,
  isOpen: (folder: string) => boolean,
  contentsOf: (folder: string) => { count: number; hasMap: boolean },
): string | null {
  if (!picked) return null
  let folder = isOpen(picked) ? picked : parentOf(picked)
  while (folder && !contentsOf(folder).hasMap && contentsOf(folder).count < 2) folder = parentOf(folder)
  return folder && !contentsOf(folder).hasMap ? folder : null
}
