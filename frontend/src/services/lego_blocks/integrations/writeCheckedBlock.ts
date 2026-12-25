import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** How long to wait before looking again. */
const LOOK_AGAIN_MS = [100, 400]

/**
 * Write a whole text file over exactly the text it was made from (`was`, null for a new file), and read it back.
 * Over anything else nothing is written, and it throws a VaultFileChangedError. Another text read back is an error.
 *
 * A read that fails is not a file that differs: the write itself went well. It is looked at again, twice, and then
 * said to be unchecked. Called "not saved", it was added once more and there were two (2026-12-25). Answers whether
 * it was checked: what goes on to delete the original must know.
 */
export async function writeCheckedBlock(path: string, text: string, was: string | null, fs: VaultFS = getVaultFS()): Promise<boolean> {
  await fs.write(path, text, { expected: was })
  for (const wait of [...LOOK_AGAIN_MS, null]) {
    let back: string
    try {
      back = await fs.read(path)
    } catch {
      if (wait !== null) await new Promise(done => setTimeout(done, wait))
      continue
    }
    if (back !== text) throw new Error(`"${path}" did not save correctly.`)
    return true
  }
  showTabNoticeBlock({ text: `It was written, but "${path.split('/').pop()}" could not be read back to check it.` })
  return false
}
