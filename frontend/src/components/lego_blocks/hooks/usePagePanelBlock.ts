import { createContext, useContext } from 'react'

/** What a page standing in the side panel (PagePanelBlock) is given in place of its own back arrow. */
export interface PagePanelPlaceBlock {
  onClose: () => void
  /** A step back inside the panel (it was opened from another page in it); null for the first. */
  onBack: (() => void) | null
  backLabel: string
  /** Shows the same thing on its own full page. */
  onOpenFull: (() => void) | null
  isPhone: boolean
}

export const PagePanelContextBlock = createContext<PagePanelPlaceBlock | null>(null)

/** The side panel this page stands in, or null on a full page: the same page is written once for both. */
export function usePagePanelBlock(): PagePanelPlaceBlock | null {
  return useContext(PagePanelContextBlock)
}
