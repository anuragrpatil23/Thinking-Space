import type { LocalModelControlApiBlock } from './localModelControlTypesBlock'
import type { SettingsQueueApiBlock } from './settingsQueueApiBlock'

/** What the desktop app tells a window about the computer it runs on (main: `systemIpcBlock.ts`). */
export interface SystemApiBlock extends SettingsQueueApiBlock, LocalModelControlApiBlock {
  powerStateGet?(): Promise<{ onBattery: boolean; lowPowerMode: boolean; known: boolean }>
  /** The first name on the Mac's account; null when there is none. */
  accountFirstNameGet?(): Promise<string | null>
  systemSelectionColorGet?(): Promise<string | null>
  onSystemSelectionColorChanged?(handler: (color: string) => void): () => void
}
