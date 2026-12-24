import type { VaultFileRecord } from '@/services/lego_blocks/integrations/dbBlock'
import type { ListedFiles, VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { withinReadLimit } from '@/services/lego_blocks/units/readLimitBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

/**
 * Of files a walk of the vault did not give, those that are not gone. A walk passes over a folder it cannot read
 * and says nothing of it (iCloud has not brought it and there is no network, another app holds it, no right to it),
 * so that every note in it looks deleted. A file is gone only when the folder it was in says so, or the folder above
 * says that folder is not there.
 */
async function filesStillThere(fs: Pick<VaultFS, 'list'>, notWalked: Iterable<string>): Promise<Set<string>> {
  const listed = new Map<string, Promise<ListedFiles | null>>()
  const listOnce = (folder: string) => {
    const known = listed.get(folder)
    if (known) return known
    const asked = withinReadLimit(fs.list(folder)).catch(() => null)
    listed.set(folder, asked)
    return asked
  }
  const isThere = async (path: string) => {
    const parts = path.split('/')
    const name = parts.pop() as string
    let folder = ''
    for (const next of parts) {
      const inside = await listOnce(folder)
      if (inside === null) return true
      if (!inside.folders.includes(next)) return false
      folder = folder ? `${folder}/${next}` : next
    }
    const inside = await listOnce(folder)
    return inside === null || inside.files.includes(name)
  }
  const there = new Set<string>()
  await Promise.all([...notWalked].map(async path => { if (await isThere(path)) there.add(path) }))
  return there
}

/** What a walk gave, and as they were in the index those it passed over that are not gone (nor left out on purpose). */
export async function withPassedOverBlock(fs: Pick<VaultFS, 'list'>, walked: VaultEntry[], indexed: Map<string, VaultFileRecord>, excludedPrefixes: string[]): Promise<VaultEntry[]> {
  const seen = new Set(walked.map(entry => entry.path))
  const missing = [...indexed.values()].filter(({ path }) => (
    !seen.has(path) && !isPathSyncExcluded(path, excludedPrefixes) && !path.split('/').some(part => part.startsWith('.') || EXCLUDED_DIRS.has(part))
  ))
  if (missing.length === 0) return walked
  const there = await filesStillThere(fs, missing.map(record => record.path))
  return [...walked, ...missing.filter(record => there.has(record.path)).map(({ path, size, mtime, ctime }) => ({ path, size, mtime, ctime: ctime ?? mtime }))]
}
