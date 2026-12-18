import { useSyncExternalStore } from 'react'
import { EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK, areExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'

const subscribe = (onChange: () => void) => {
  window.addEventListener(EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK, onChange)
  return () => window.removeEventListener(EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK, onChange)
}

/** Whether the Explorer numbers the open folder's items; follows Settings at once. */
export function useExplorerNumbersShownBlock(): boolean {
  return useSyncExternalStore(subscribe, areExplorerNumbersShownBlock, () => false)
}
