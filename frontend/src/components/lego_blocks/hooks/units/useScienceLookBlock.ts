import { useSyncExternalStore } from 'react'

/** What a scientific chart is drawn on: nothing, graph paper, or a dark instrument. One choice for all of them, on this device. */
export type ScienceLookBlock = 'plain' | 'paper' | 'night'
const KEY = 'ltm-science-look'
const heard = new Set<() => void>()

function read(): ScienceLookBlock {
  try {
    const kept = localStorage.getItem(KEY)
    return kept === 'paper' || kept === 'night' ? kept : 'plain'
  } catch { return 'plain' }
}

export function setScienceLookBlock(look: ScienceLookBlock): void {
  try { if (look === 'plain') localStorage.removeItem(KEY); else localStorage.setItem(KEY, look) } catch { /* a private window keeps nothing */ }
  for (const tell of heard) tell()
}

const hear = (tell: () => void) => { heard.add(tell); return () => { heard.delete(tell) } }
export const useScienceLookBlock = (): ScienceLookBlock => useSyncExternalStore(hear, read, () => 'plain' as const)
