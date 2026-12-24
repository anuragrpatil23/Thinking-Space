import { createCanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

export const HOME_CANVAS_PATH = '.thinking-space/home-canvas.json'
export const HOME_CANVAS_DIR = '.thinking-space'
export const HOME_CANVAS_VERSION = 1

export const homeCanvasStorage = createCanvasStorageAdapter({
  path: HOME_CANVAS_PATH,
  dir: HOME_CANVAS_DIR,
  version: HOME_CANVAS_VERSION,
})

/** A note's card on Home follows the note when it, or a folder above it, is renamed or moved. Not from the phone:
 *  the board's file is written by the computers only (boardInboxBlock). */
export async function moveNotesOnHomeBoardBlock(from: string, to: string): Promise<void> {
  if (isCapacitorNative()) return
  await homeCanvasStorage.changeOnDisk(tiles => tiles.map(tile => (
    tile.type === 'note' ? { ...tile, filePath: remapPathAfterMoveBlock(tile.filePath, from, to) } : tile
  )))
}
