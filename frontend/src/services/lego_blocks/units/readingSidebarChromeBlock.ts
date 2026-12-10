import { createSidebarChromeBlock, type SidebarChromeStateBlock } from './sidebarChromeBlock'

// The Reading tab's side menu (Review, Highlights, AI Textbooks): the top bar's
// show/hide button and the tab talk through these events, as the other tabs do.

export interface ReadingSidebarChromeStateBlock extends SidebarChromeStateBlock {}

const block = createSidebarChromeBlock<ReadingSidebarChromeStateBlock>('reading')

export const READING_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK = block.toggleEvent
export const dispatchReadingSidebarChromeStateBlock = block.dispatchState
export const readingSidebarChromeBlock = block
