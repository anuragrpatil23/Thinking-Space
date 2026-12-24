import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isUntouchedBoardBlock } from '@/services/lego_blocks/units/homeSeedTilesBlock'

/** A file of the person's own. Hidden ones are the app's or the system's, but for one that iCloud has not brought down yet. */
const isOwnFile = (name: string) => !name.startsWith('.') || name.endsWith('.icloud')

/** True when the folder holds no file yet and nobody used the board. It asks the folder itself and stops at the first
 *  file, so it neither waits for the index nor takes a half-read vault for an empty one. Throws when the folder does
 *  not answer: that is not an empty one. */
export async function isBeforeFirstNoteBlock({ fs, readBoard, readInbox }: {
  fs: Pick<VaultFS, 'list'>
  readBoard: () => Promise<CanvasTile[] | null>
  readInbox: () => Promise<unknown[]>
}): Promise<boolean> {
  const folders = ['']
  for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
    const listed = await fs.list(folder)
    if (listed.files.some(isOwnFile)) return false
    for (const name of listed.folders) if (!name.startsWith('.')) folders.push(folder ? `${folder}/${name}` : name)
  }
  return (await readInbox()).length === 0 && isUntouchedBoardBlock((await readBoard()) ?? [])
}
