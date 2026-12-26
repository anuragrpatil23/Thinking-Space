import { isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { getLatestVaultFileRecords, getNodesByPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { splitFrontmatterDocumentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { linkPreviewExcerptBlock } from '@/services/lego_blocks/units/linkPreviewExcerptBlock'
import { isOwnNotePathBlock } from '@/services/lego_blocks/integrations/ownNoteBlock'
import { readFileActivityIgnoredPaths } from '@/services/lego_blocks/integrations/fileActivityBlock'

export interface LatestNoteBlock {
  path: string
  title: string
  /** Its first words. */
  excerpt: string
  /** Ms. */
  changedAt: number
}

/** First words of notes that have no row in the index (no front matter yet), by path and time: read once per change. */
const readWords = new Map<string, string>()

async function firstWords(path: string, mtime: number): Promise<string> {
  const key = `${mtime} ${path}`
  const known = readWords.get(key)
  if (known !== undefined) return known
  const body = await getVaultFS().read(path).then(text => splitFrontmatterDocumentBlock(text).body.slice(0, 600), () => '')
  if (readWords.size > 60) readWords.clear()
  readWords.set(key, body)
  return body
}

/** The notes changed last, newest first. The order comes from the index, with no walk of the vault.
 *  `fromIndexOnly`: a note the index has no words of is not opened for them (on the phone it may have to come from iCloud). */
export async function readLatestNotesOrch(limit: number, fromIndexOnly = false): Promise<LatestNoteBlock[]> {
  const leftOut = readFileActivityIgnoredPaths()
  // A few more than asked for, since a session's record is known only from its row.
  const files = await getLatestVaultFileRecords(limit * 2, path => isOwnNotePathBlock(path, leftOut) && !isInHiddenFolderBlock(path))
  const rows = await getNodesByPaths(files.map(file => file.path))
  const notes = files
    .filter(file => { const row = rows.get(file.path); return !row?.sessionId && !row?.runId })
    .slice(0, limit)
  return Promise.all(notes.map(async file => {
    const words = rows.get(file.path)?.bodyExcerpt ?? (fromIndexOnly ? '' : await firstWords(file.path, file.mtime))
    const { title, excerpt } = linkPreviewExcerptBlock(file.path, words)
    return { path: file.path, title, excerpt, changedAt: file.mtime * 1000 }
  }))
}
