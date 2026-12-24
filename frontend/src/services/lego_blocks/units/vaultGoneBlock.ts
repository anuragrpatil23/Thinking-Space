// The folder with the notes is not at its place: renamed, moved, or its disk taken out. Nothing is
// written then: a write would make an empty folder in the old place and put the words where nobody
// looks. What is typed waits in the journal and the open pages, which try again (docs/contracts/DURABILITY.md).

import { useSyncExternalStore } from 'react'

let goneFrom: string | null = null
const listeners = new Set<() => void>()

/** The folder's old place, or null when it is there. */
export function setVaultGoneBlock(place: string | null): void {
  if (place === goneFrom) return
  goneFrom = place
  listeners.forEach(listener => listener())
}

export class VaultGoneErrorBlock extends Error {
  constructor(place: string) {
    super(`Your folder is not at ${place} any more, so nothing was saved there.`)
    this.name = 'VaultGoneErrorBlock'
  }
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function useVaultGoneBlock(): string | null {
  return useSyncExternalStore(subscribe, () => goneFrom)
}
