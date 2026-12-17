import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

export interface ToolsSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const toolsSidebarChromeBlock = createSidebarChromeBlock<ToolsSidebarChromeStateBlock>('tools')
