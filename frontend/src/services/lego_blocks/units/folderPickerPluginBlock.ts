import { registerPlugin } from '@capacitor/core'

export interface FolderPickerPluginBlockDef {
  pickFolder(): Promise<{ url: string; accessing: boolean }>
  /** Where the folder that was chosen is now. */
  restoreBookmark(): Promise<{ url: string }>
}

export const folderPickerPluginBlock = registerPlugin<FolderPickerPluginBlockDef>('FolderPicker')
