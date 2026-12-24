import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

export interface SettingsSidebarChromeStateBlock extends SidebarChromeStateBlock {}

const block = createSidebarChromeBlock<SettingsSidebarChromeStateBlock>('settings')

export const settingsSidebarChromeBlock = block
