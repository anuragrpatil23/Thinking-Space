import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

export interface OrganizerSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const organizerSidebarChromeBlock = createSidebarChromeBlock<OrganizerSidebarChromeStateBlock>('organizer')
