import type { LidAwakeApiBlock } from './lidAwakeTypesBlock'
import type { LocalModelControlApiBlock } from './localModelControlTypesBlock'
import type { SettingsQueueApiBlock } from './settingsQueueApiBlock'
import type { ThisMacApiBlock } from './thisMacTypesBlock'

/** What the desktop app tells a window about the computer it runs on (main: `systemIpcBlock.ts`). */
export interface SystemApiBlock extends SettingsQueueApiBlock, LocalModelControlApiBlock, LidAwakeApiBlock, ThisMacApiBlock {
  powerStateGet?(): Promise<{ onBattery: boolean; lowPowerMode: boolean; known: boolean }>
  /** The first name on the Mac's account; null when there is none. */
  accountFirstNameGet?(): Promise<string | null>
  /** The window's own zoom as Chromium counts it: 0 is 100%, each level a fifth larger. The View menu's value. */
  appZoomGet?(): number
  /** Kept within bounds by the desktop's side too. */
  appZoomSet?(level: number): void
  /** Whether two fingers may magnify this window; false also brings it back to normal size at once. */
  appPinchZoomSet?(on: boolean): void
  systemSelectionColorGet?(): Promise<string | null>
  onSystemSelectionColorChanged?(handler: (color: string) => void): () => void
  /** A newer version of this copy lies ready. It goes in by itself when nobody is at the Mac. */
  updateReadyGet?(): Promise<boolean>
  onUpdateReadyChanged?(handler: (isReady: boolean) => void): () => void
  /** Now, because the person pressed Restart. False: there was nothing to restart for. */
  updateRestart?(): Promise<boolean>
}
