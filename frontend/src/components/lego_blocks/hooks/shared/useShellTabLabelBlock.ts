import { useSyncExternalStore } from 'react'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'
import { getPlaceLabelBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { isAtFirstStepBlock, onNativeStepsBlock } from '@/services/lego_blocks/units/nativeStepsBlock'

const never = () => false

/**
 * What the tab in front is called. A phone shows one tab at a time, so its pill names the place on screen
 * (getPlaceLabelBlock); the iPad's pill does too. On the iPhone's first screen of a tab its list is shown, and the
 * page the address names is under it: the dock said "Feed" over F9's list.
 */
export function useShellTabLabelBlock({ layout, currentRoute, placeLabelByPath, ownLabel }: {
  layout: Pick<UILayoutState, 'mode' | 'surface'>
  currentRoute: string
  placeLabelByPath: Map<string, string>
  ownLabel: string
}): { namesPlaces: boolean; shellTabLabel: string } {
  const onIos = layout.surface === 'capacitor-ios'
  const isListShown = useSyncExternalStore(onNativeStepsBlock, onIos && layout.mode === 'phone' ? isAtFirstStepBlock : never)
  const namesPlaces = layout.mode === 'phone' || onIos
  return { namesPlaces, shellTabLabel: namesPlaces ? getPlaceLabelBlock(currentRoute, placeLabelByPath, { isListShown }) : ownLabel }
}
