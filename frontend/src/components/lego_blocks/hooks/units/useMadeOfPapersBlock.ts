import { createContext, useContext, type ReactNode } from 'react'
import type { MadeOfPaperBlock } from '@/services/lego_blocks/units/madeOfBlock'

export type DrawMadeOfPapersBlock = (papers: MadeOfPaperBlock[]) => ReactNode

export const MadeOfPapersContextBlock = createContext<DrawMadeOfPapersBlock | null>(null)

/** How the papers behind a figure are drawn here: a workspace's frame says it, which knows whose folders they are in. */
export const useMadeOfPapersBlock = () => useContext(MadeOfPapersContextBlock)
