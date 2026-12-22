import { createSidebarChromeBlock, type SidebarChromeStateBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'

export interface SiResearchSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const siResearchSidebarChromeBlock = createSidebarChromeBlock<SiResearchSidebarChromeStateBlock>('si-research')
