/** Said when a setting was changed by something other than this page (an agent on this Mac): whoever shows one reads it again. */
export const SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK = 'thinkingspace:settings-changed-outside'

/** The doors on `window.electronAPI`; absent outside the desktop app. What they carry: electron/src/lego_blocks/settingsQueueCoreBlock.ts. */
export interface SettingsQueueApiBlock {
  settingsQueueWaiting?(): unknown
  /** The page has it, or `problem` says why it would not take it. */
  settingsQueueDone?(id: string, problem?: string): Promise<void>
  settingsQueueNow?(now: { values: Record<string, unknown>; secrets: Record<string, boolean> }): Promise<void>
  onSettingsQueueChanges?(handler: (changes: unknown) => void): () => void
}
