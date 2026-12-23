import type { LocalModelControlBlock } from '../../../../electron/src/lego_blocks/localModelControlCoreBlock'

// The choice, its check and its file live beside the main process, which writes
// it: electron/src/lego_blocks/localModelControlCoreBlock.ts.
export type { LocalModelControlBlock }

/** The doors to it on `window.electronAPI`; absent outside the desktop app. */
export interface LocalModelControlApiBlock {
  localModelControlRead?(): Promise<LocalModelControlBlock>
  /** Gives back what is kept. */
  localModelControlSave?(next: LocalModelControlBlock): Promise<LocalModelControlBlock>
}
