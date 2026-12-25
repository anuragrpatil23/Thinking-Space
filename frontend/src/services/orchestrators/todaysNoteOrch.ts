import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { splitFrontmatterDocumentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { linkPreviewExcerptBlock } from '@/services/lego_blocks/units/linkPreviewExcerptBlock'
import { lastWordsAreInBlock } from '@/services/lego_blocks/units/openFilesBlock'

export interface TodaysNoteBlock {
  path: string
  /** `unwritten`: no file, or nothing in it. `unreadable`: it may be there (iCloud has not brought it down). */
  state: 'written' | 'unwritten' | 'unreadable'
  /** Its first words; empty for a note that has none, such as a drawing. */
  line: string
}

const LINE_CHARS = 160

/** The day's note, from its file: what New Note still holds of it is saved first, or the old words would be read. */
export async function readTodaysNoteOrch(path: string): Promise<TodaysNoteBlock> {
  try {
    await lastWordsAreInBlock(path)
    const text = await readIfThereBlock(getVaultFS(), path)
    const body = text === null ? '' : splitFrontmatterDocumentBlock(text).body.trim()
    if (!body) return { path, state: 'unwritten', line: '' }
    // With no title of its own the file's name comes back, which is the date
    const { title, excerpt } = linkPreviewExcerptBlock('', body, LINE_CHARS)
    return { path, state: 'written', line: excerpt || title }
  } catch {
    return { path, state: 'unreadable', line: '' }
  }
}
