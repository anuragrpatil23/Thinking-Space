import { createSidebarChromeBlock, type SidebarChromeStateBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'

export interface WebullSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const webullSidebarChromeBlock = createSidebarChromeBlock<WebullSidebarChromeStateBlock>('webull')
