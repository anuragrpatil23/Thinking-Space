import { registerPlugin } from '@capacitor/core'

export interface FolderPickerPluginBlockDef {
  /** `url` is where the folder is; `name` is what it is kept under for good (VaultFolder.swift). */
  pickFolder(): Promise<{ url: string; name: string; accessing: boolean }>
  /** Where the folder that was chosen is now. */
  restoreBookmark(): Promise<{ url: string }>
}

export const folderPickerPluginBlock = registerPlugin<FolderPickerPluginBlockDef>('FolderPicker')
