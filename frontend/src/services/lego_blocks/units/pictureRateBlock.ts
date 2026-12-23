// How many pictures a second decoration may take, decided here for the whole app from what it can
// see: nobody has to find a setting (docs/contracts/ENERGY.md). Decoration only: scrolling, typing
// and what a person moves are always drawn as fast as the screen goes.

const FULL = 30
const LIGHT = 10
/** Untouched for so long, decoration rests: the first for any machine, the second for a weak one. */
const REST_MS = 60_000
const REST_SOON_MS = 10_000
/** So many ticks in a row at less than half the pace asked for mean the machine cannot keep up. */
const LATE_IN_A_ROW = 8

export interface MachineSeenBlock { cores?: number; memoryGb?: number }

/** A machine with few cores or little memory. A browser may not say; then it is taken as able. */
export function isWeakMachineBlock({ cores, memoryGb }: MachineSeenBlock): boolean {
  return (cores !== undefined && cores <= 4) || (memoryGb !== undefined && memoryGb <= 4)
}

function machineSeen(): MachineSeenBlock {
  if (typeof navigator === 'undefined') return {}
  return { cores: navigator.hardwareConcurrency || undefined, memoryGb: (navigator as { deviceMemory?: number }).deviceMemory }
}

/** Follows one moving thing: `tick(gapMs)` with the time since the last tick, answers the rate to use now. */
export function pictureRateBlock(machine: MachineSeenBlock = machineSeen()) {
  let rate = isWeakMachineBlock(machine) ? LIGHT : FULL
  let late = 0
  return {
    get rate() { return rate },
    get restAfterMs() { return rate === LIGHT ? REST_SOON_MS : REST_MS },
    tick(gapMs: number): number {
      late = gapMs > 2 * (1000 / rate) ? late + 1 : 0
      if (late >= LATE_IN_A_ROW) rate = LIGHT
      return rate
    },
  }
}
