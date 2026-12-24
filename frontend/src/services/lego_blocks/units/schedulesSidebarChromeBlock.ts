import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

export interface SchedulesSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const schedulesSidebarChromeBlock = createSidebarChromeBlock<SchedulesSidebarChromeStateBlock>('schedules')
