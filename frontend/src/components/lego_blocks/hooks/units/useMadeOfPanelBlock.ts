import { createContext, useContext } from 'react'
import type { MadeOfPressBlock, MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'

/** Whoever opened what is in the panel, and hears when it is closed or another takes its place. */
export interface MadeOfOwnerBlock { onClose: () => void }

/** The panel at the side of a workspace (`useMadeOfPanelHostBlock`): one for the whole frame, and in it what was opened last. */
export interface MadeOfPanelBlock {
  isOpen: () => boolean
  open: (owner: MadeOfOwnerBlock, root: () => MadeOfStepBlock, path?: MadeOfPressBlock[]) => void
  /** The same thing, worked out anew: its rows changed under it. */
  follow: (owner: MadeOfOwnerBlock, root: () => MadeOfStepBlock) => void
  /** The owner is gone, and what it showed with it. Nothing when another has the panel by now. */
  leave: (owner: MadeOfOwnerBlock) => void
}

export const MadeOfPanelContextBlock = createContext<MadeOfPanelBlock | null>(null)

/** Null outside a workspace's frame, where there is no side to open anything at. */
export const useMadeOfPanelBlock = () => useContext(MadeOfPanelContextBlock)
