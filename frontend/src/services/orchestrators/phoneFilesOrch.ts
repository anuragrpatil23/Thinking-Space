import { getNodesByPaths, getVaultIndexPaths, getVaultIndexRecordsByPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { linkPreviewExcerptBlock } from '@/services/lego_blocks/units/linkPreviewExcerptBlock'
import type { PhoneFileLineBlock } from '@/services/lego_blocks/units/phoneFileWordsBlock'

/** When each of these files was changed and how it begins, from the index alone: no file is opened, so none has to come from iCloud. */
export async function readPhoneFileLinesOrch(paths: string[]): Promise<Map<string, PhoneFileLineBlock>> {
  const [records, rows] = await Promise.all([getVaultIndexRecordsByPaths(paths), getNodesByPaths(paths)])
  return new Map(records.map(({ path, mtime }) => [path, { changedAt: mtime * 1000, words: linkPreviewExcerptBlock(path, rows.get(path)?.bodyExcerpt ?? '').excerpt }]))
}

export interface PhoneFolderFactsBlock {
  /** How many files are in a folder, at any depth. */
  counts: ReadonlyMap<string, number>
  /** The folders that hold a folder. */
  withFolders: ReadonlySet<string>
}

/** What a folder's row says of it, for every folder at once, in one pass over the index's paths. */
export async function readPhoneFolderFactsOrch(): Promise<PhoneFolderFactsBlock> {
  const counts = new Map<string, number>()
  const withFolders = new Set<string>()
  for (const path of await getVaultIndexPaths()) {
    let isDeeper = false
    for (let cut = path.lastIndexOf('/'); cut > 0; cut = path.lastIndexOf('/', cut - 1)) {
      const folder = path.slice(0, cut)
      counts.set(folder, (counts.get(folder) ?? 0) + 1)
      if (isDeeper) withFolders.add(folder)
      isDeeper = true
    }
  }
  return { counts, withFolders }
}
