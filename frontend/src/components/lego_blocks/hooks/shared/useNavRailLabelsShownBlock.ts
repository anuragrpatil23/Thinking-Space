import { useSyncExternalStore } from 'react'
import { NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK, areNavRailLabelsShownBlock } from '@/services/lego_blocks/units/navRailLabelsSettingBlock'

const subscribe = (onChange: () => void) => {
  window.addEventListener(NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK, onChange)
  return () => window.removeEventListener(NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK, onChange)
}

/** Whether the rail shows each tab's name under its icon; follows Settings at once. */
export function useNavRailLabelsShownBlock(): boolean {
  return useSyncExternalStore(subscribe, areNavRailLabelsShownBlock, () => false)
}
