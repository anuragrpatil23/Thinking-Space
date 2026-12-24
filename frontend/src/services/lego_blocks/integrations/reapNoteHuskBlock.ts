import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isReapableNoteHuskBlock } from '@/services/lego_blocks/units/noteHuskBlock'

/** Delete an empty, app-generated note left behind at `path`.
 *
 *  Safe by construction: the file is read again, and goes only when its
 *  frontmatter is all the app's own and its body and canvas are empty. Such a
 *  file holds nothing a person typed, so even when the journal has unsaved text
 *  for this path, that text is not in here, and is still offered afterwards.
 *
 *  Every failure leaves the file alone. A stray empty note is a nuisance; a
 *  wrongly deleted one is not recoverable. */
export async function reapNoteHuskBlock(path: string | null): Promise<void> {
  if (!path) return
  try {
    const fs = getVaultFS()
    if (!(await fs.exists(path))) return
    const content = await fs.read(path)
    if (!isReapableNoteHuskBlock({ content, filename: path.split('/').pop() ?? '' })) return
    await fs.delete(path)
  } catch {
    // Unreadable, undeletable, or vault unavailable: leave it.
  }
}
