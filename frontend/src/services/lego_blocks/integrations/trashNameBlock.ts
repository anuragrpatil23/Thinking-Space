import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'

/** What this device calls the place a deleted file goes to: on the iPhone and iPad it is the Files app's. */
export function trashNameBlock(): string {
  if (!isElectron()) return 'Recently Deleted'
  return /^Win/i.test(navigator.platform) ? 'the Recycle Bin' : 'the Trash'
}

/** The button that does it: "Move to Trash". */
export const moveToTrashLabelBlock = (): string => `Move to ${trashNameBlock().replace(/^the /, '')}`
