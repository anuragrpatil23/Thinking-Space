// Whether this is a machine to go easy on, decided here for the whole app from what a page can see:
// nobody has to find a setting (docs/reference/blocks/weak-computers.md). Ask `weakMachineBlock()`
// where being easier costs a good machine nothing: how much is kept, how smooth decoration is.
// Never to leave something out.

export interface MachineSeenBlock { cores?: number; memoryGb?: number; kind?: 'mac' | 'phone' | 'other' }

/**
 * Little memory or few cores. `cores` counts threads: a cheap laptop with 4 cores says 8, and so does
 * a good Mac, so outside a Mac 8 is still few. A phone or iPad is not weak by being one: a new one must
 * not look poorer, and 8 GB is much for it. What is not said counts for nothing.
 */
export function isWeakMachineBlock({ cores, memoryGb, kind }: MachineSeenBlock): boolean {
  return (memoryGb !== undefined && memoryGb <= (kind === 'phone' ? 4 : 8)) || (cores !== undefined && cores <= (kind === 'other' ? 8 : 4))
}

/** What this page can see. An iPad says it is a Mac, one with a touch screen; WebKit never says the memory. */
export function machineSeenBlock(): MachineSeenBlock {
  if (typeof navigator === 'undefined') return {}
  const { hardwareConcurrency, userAgent, maxTouchPoints, deviceMemory } = navigator as Navigator & { deviceMemory?: number }
  const isMac = /Macintosh/.test(userAgent)
  const isPhone = /iPhone|iPad|Android/.test(userAgent) || (isMac && maxTouchPoints > 1)
  const kind = isPhone ? 'phone' : isMac ? 'mac' : /Windows|Linux|CrOS/.test(userAgent) ? 'other' : undefined
  return { cores: hardwareConcurrency || undefined, memoryGb: deviceMemory, kind }
}

let answer: boolean | undefined
/** This machine, asked once: neither its cores nor its memory change while the app is open. */
export function weakMachineBlock(): boolean {
  return answer ??= isWeakMachineBlock(machineSeenBlock())
}
