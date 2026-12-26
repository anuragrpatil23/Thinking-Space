/** "Keep working with the lid closed", as the desktop's side tells it (electron/src/lego_blocks/lidAwakeBlock.ts). */
export type LidAwakeStateBlock =
  | { can: false; why: 'not-a-mac' | 'no-lid' | 'development' }
  | { can: true; isOn: boolean; /** What runs came with an older version of the app. */ isOlder: boolean; isPluggedIn: boolean }

export interface LidAwakeApiBlock {
  lidAwakeRead?(): Promise<LidAwakeStateBlock>
  /** macOS asks for the password in its own window before anything is changed. */
  lidAwakeSet?(on: boolean): Promise<'done' | 'cancelled' | 'failed'>
}
