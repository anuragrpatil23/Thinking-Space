import type { ThreadsSettingsBlock } from '../../../../electron/src/lego_blocks/threadsSettingsCoreBlock'

// The choices themselves, their checks and their file live beside the main
// process, which writes them: electron/src/lego_blocks/threadsSettingsCoreBlock.ts.
export type { ThreadsSettingsBlock }

/** The doors to them on `window.electronAPI`; absent outside the desktop app. `Save` gives what is kept after it, which is what was there when the person says no. */
export interface ThreadsSettingsApiBlock {
  threadsSettingsRead?(): Promise<ThreadsSettingsBlock>
  threadsSettingsSave?(next: ThreadsSettingsBlock): Promise<ThreadsSettingsBlock>
}
