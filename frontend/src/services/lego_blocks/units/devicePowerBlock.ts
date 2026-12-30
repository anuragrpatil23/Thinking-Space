import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

// How the iPhone's or iPad's battery stands, for the record of a sitting (readingSittingBlock). Asked for once, and
// after that iOS tells when it changes: nothing here has a clock. iOS says the level in steps, so one sitting proves
// little and many together do. Elsewhere there is no answer, and records go without.

export interface DevicePowerBlock {
  /** Percent. */
  level: number
  charging: boolean
  lowPower: boolean
  /** The screen's, in percent. It costs more than anything the app does, so two sittings compare only with it known. */
  brightness: number
}

/** The battery over one sitting. */
export interface PowerSpentBlock {
  from: number
  to: number
  lowPower: boolean
  brightness: number
  /** On the charger for some of it, so `from` and `to` say nothing of what was used. */
  charged?: true
}

/** The native side of keeping the screen on and of the battery: `IdleTimerPlugin.swift`. */
export const idleTimerPluginBlock = registerPlugin<{
  setEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>
  power(): Promise<DevicePowerBlock>
  addListener(name: 'power', tell: (power: DevicePowerBlock) => void): Promise<PluginListenerHandle>
}>('IdleTimer')

let latest: DevicePowerBlock | null = null
let watching = false

export const noteDevicePowerBlock = (power: DevicePowerBlock | null): void => { latest = power && power.level >= 0 ? power : null }

export function watchDevicePowerBlock(): void {
  if (watching || Capacitor.getPlatform() !== 'ios') return
  watching = true
  void idleTimerPluginBlock.addListener('power', noteDevicePowerBlock).catch(() => undefined)
  // An app from before this has no such method: its records go without.
  void idleTimerPluginBlock.power().then(noteDevicePowerBlock).catch(() => undefined)
}

/** The sitting's battery so far, with how it stands now added. */
export function addPowerSpentBlock(spent: PowerSpentBlock | null): PowerSpentBlock | null {
  if (!latest) return spent
  const { level, charging, lowPower, brightness } = latest
  return { from: spent?.from ?? level, to: level, lowPower, brightness, ...(charging || spent?.charged ? { charged: true as const } : {}) }
}
