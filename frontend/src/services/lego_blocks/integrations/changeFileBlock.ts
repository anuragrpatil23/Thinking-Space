import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'

/** The app's windows take turns. Another program or device does not, so what it wrote in between is read and changed again. */
const TRIES = 4

/**
 * Change a file: `change` is given its text as it is now, after every change before it in every window, and
 * answers the whole new text, or null to leave it. Null is given when there certainly is no such file; its
 * folders are then made. Throws, and writes nothing, when the file is there and cannot be read.
 * `change` can be asked again, so it does nothing but answer. Never call this for the same file from inside it.
 */
export function changeFileBlock(path: string, change: (now: string | null) => string | null | Promise<string | null>, fs: VaultFS = getVaultFS()): Promise<void> {
  return inTurnBlock(path, async () => {
    for (let tries = 1; ; tries += 1) {
      const now = await readIfThereBlock(fs, path)
      const next = await change(now)
      if (next === null || next === now) return
      const folders = now === null ? path.split('/').slice(0, -1) : []
      for (let depth = 1; depth <= folders.length; depth += 1) await fs.mkdir(folders.slice(0, depth).join('/')).catch(() => undefined) // there already
      try {
        await fs.write(path, next, { expected: now })
        return
      } catch (error) {
        // A new file somebody else made first is refused in other words.
        const isChanged = error instanceof VaultFileChangedError || (now === null && !(await isCertainlyMissingBlock(fs, path)))
        if (!isChanged || tries === TRIES) throw error
      }
    }
  })
}

/** Add lines to the end of a log of one record a line. */
export const addLinesBlock = (now: string | null, lines: string[]): string => `${now ?? ''}${now && !now.endsWith('\n') ? '\n' : ''}${lines.join('\n')}\n`
