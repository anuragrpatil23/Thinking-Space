// The desktop's linked folders and its linked GitHub repos as one list. The
// folder on disk comes first: it has the files git never sees (logs, a run's
// input pictures) and work not yet pushed. A repo on GitHub stands in only
// when no reachable folder has its name, because the drive is not mounted or
// the repo was never cloned here. Records find a repo by name, so two rows
// with one name would be a clash, and this never makes one.

export interface LinkedFolderRowBlock {
  id: string
  path: string
  kind: 'papers' | 'code'
  available: boolean
}

const nameOf = (path: string) => path.replace(/\/+$/, '').split('/').pop() || path

export function mergeLinkedFolderRowsBlock(disk: LinkedFolderRowBlock[], github: LinkedFolderRowBlock[]): LinkedFolderRowBlock[] {
  const reachable = new Set(disk.filter(row => row.kind === 'code' && row.available).map(row => nameOf(row.path)))
  const standIns = github.filter(row => !reachable.has(nameOf(row.path)))
  const covered = new Set(standIns.map(row => nameOf(row.path)))
  return [...disk.filter(row => !(row.kind === 'code' && !row.available && covered.has(nameOf(row.path)))), ...standIns]
}
