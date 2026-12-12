import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

export interface OrganizerSidebarChromeStateBlock extends SidebarChromeStateBlock {
  headerVisible: boolean
  showHeaderToggle: boolean
}

const block = createSidebarChromeBlock<OrganizerSidebarChromeStateBlock>('organizer')

export const ORGANIZER_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK = block.toggleEvent

export const dispatchOrganizerSidebarChromeStateBlock = block.dispatchState

export const organizerSidebarChromeBlock = block
