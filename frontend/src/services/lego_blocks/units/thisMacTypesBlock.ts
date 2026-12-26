/** What goes on by itself on this Mac, as the desktop's side tells it (electron/src/lego_blocks/thisMacBlock.ts, which
 *  has the same shapes). Facts only: the words are thisMacWordsBlock.ts. */
export interface ThisMacLineBlock { at: string; text: string; isBad: boolean }
export interface ThisMacJobBlock {
  isOn: boolean
  /** launchd has it. On and not loaded: something is wrong. */
  isLoaded: boolean
  /** Its last run ended badly. */
  isFailing: boolean
  /** The newest first; null: none is kept. */
  log: ThisMacLineBlock[] | null
}
export interface ThisMacDeviceBlock { name: string; until: string | null; says: string; since: string | null; badSince: string | null }
export interface ThisMacAppBlock { bundle: string; name: string; devices: ThisMacDeviceBlock[] }
export interface ThisMacScheduleBlock {
  key: string; title: string; isOn: boolean
  /** The times of a day it starts, "HH:MM"; empty for one that goes by an interval. */
  times: string[]
  everyMinutes: number | null
  lastAt: string | null
  failures: number
  lastError: string | null
}
export type ThisMacStateBlock =
  | { can: false; why: 'not-a-mac' | 'development' }
  | {
    can: true
    /** `canRun`: it needs the Python that comes with Apple's command line tools. */
    memory: ThisMacJobBlock & { canRun: boolean }
    sessions: ThisMacJobBlock & { open: number | null; problem: string | null; hasIterm: boolean }
    /** Null: no folder is linked. */
    model: (ThisMacJobBlock & { folder: string; isRunning: boolean; isMakingRoom: boolean }) | null
    /** Null: this Mac builds no iPhone app of its own. */
    renew: (ThisMacJobBlock & { apps: ThisMacAppBlock[] }) | null
    /** Null: no bot is set up. `failedSince`: it could not be reached since then. */
    telegram: { isOn: boolean; okAt: string | null; failedSince: string | null; reason: string | null } | null
    /** Null: it tells by Telegram, so without that there is none. */
    health: { isOn: boolean; lastAt: string | null } | null
    schedules: ThisMacScheduleBlock[]
  }
export type ThisMacSwitchBlock = 'memory' | 'sessions' | 'model' | 'renew' | 'telegram' | 'health'

export interface ThisMacApiBlock {
  thisMacRead?(): Promise<ThisMacStateBlock>
  thisMacSet?(what: ThisMacSwitchBlock, on: boolean): Promise<void>
  /** The desktop asks for the folder, and shows what it would switch. False: the person said no. */
  thisMacLinkModel?(): Promise<boolean>
  thisMacUnlinkModel?(): Promise<void>
  /** The renewals look again now, and rest from no failure for this once. */
  thisMacRenewNow?(): Promise<void>
}
