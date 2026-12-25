import { useSyncExternalStore } from 'react'
import { EXPLORER_WAY_CHANGED_EVENT_BLOCK, isExplorerWayShownBlock } from '@/services/lego_blocks/units/explorerWaySettingBlock'

const subscribe = (onChange: () => void) => {
  window.addEventListener(EXPLORER_WAY_CHANGED_EVENT_BLOCK, onChange)
  return () => window.removeEventListener(EXPLORER_WAY_CHANGED_EVENT_BLOCK, onChange)
}

/** Whether the Explorer shows the way to the folder picked; follows Settings at once. */
export function useExplorerWayShownBlock(): boolean {
  return useSyncExternalStore(subscribe, isExplorerWayShownBlock, () => false)
}
