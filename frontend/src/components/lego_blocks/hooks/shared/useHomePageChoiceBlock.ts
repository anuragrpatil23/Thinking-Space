import { useSyncExternalStore } from 'react'
import { HOME_PAGE_CHANGED_EVENT_BLOCK, readHomePageChoiceBlock, type HomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'

const subscribe = (onChange: () => void) => {
  window.addEventListener(HOME_PAGE_CHANGED_EVENT_BLOCK, onChange)
  return () => window.removeEventListener(HOME_PAGE_CHANGED_EVENT_BLOCK, onChange)
}

/** The Home page choice from Settings; follows a change at once. */
export function useHomePageChoiceBlock(): HomePageChoiceBlock {
  return useSyncExternalStore(subscribe, readHomePageChoiceBlock, () => 'auto')
}
