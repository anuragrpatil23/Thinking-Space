import { createSidebarChromeBlock, type SidebarChromeStateBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'

// The top bar's "show / hide sidebar" button for a workspace tab (a personal
// tab built on WorkspaceShellBlock). One channel serves every such tab,
// because only one is on screen at a time: the shell reports its state here
// and listens here for the button.
export interface WorkspaceTabSidebarChromeStateBlock extends SidebarChromeStateBlock {}

export const workspaceTabSidebarChromeBlock = createSidebarChromeBlock<WorkspaceTabSidebarChromeStateBlock>('workspace-tab')
