// Whether a folder commits and pushes itself, and how the last time went. Kept on this computer and for each
// folder: another computer, or another folder opened here, never starts pushing because this one does.
import type { HeldFileBlock } from '@/services/lego_blocks/units/autoCommitRulesBlock'
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

export interface AutoCommitStateBlock {
  isOn: boolean
  /** The last time it was seen to, whatever came of it. Due again when a time to do it has passed since. */
  seenToAt: number
  /** Since when it has been due and waited for a quiet moment; null when it does not wait. */
  waitingSince: number | null
  pushedAt: number | null
  /** The commit is made and there was no connection: when to try the push alone again. */
  pushAgainAt: number | null
  /** What went wrong, in a few words; gone after the next time that goes well. */
  problem: string | null
  /** New files that hold it back until a person says what to do with them. */
  held: HeldFileBlock[]
  /** Files a person said to send anyway. */
  allowed: string[]
}

const NEW: AutoCommitStateBlock = { isOn: false, seenToAt: 0, waitingSince: null, pushedAt: null, pushAgainAt: null, problem: null, held: [], allowed: [] }
const listeners = new Set<() => void>()

const readAll = () => getJsonStorageItem<Record<string, Partial<AutoCommitStateBlock>>>(STORAGE_KEYS.autoCommitByVault, {}) ?? {}

export const readAutoCommitBlock = (vaultRoot: string): AutoCommitStateBlock => ({ ...NEW, ...readAll()[vaultRoot] })

export function changeAutoCommitBlock(vaultRoot: string, change: Partial<AutoCommitStateBlock>): void {
  setJsonStorageItem(STORAGE_KEYS.autoCommitByVault, { ...readAll(), [vaultRoot]: { ...readAutoCommitBlock(vaultRoot), ...change } })
  for (const listener of [...listeners]) listener()
}

/** Told of a change in any window. */
export function onAutoCommitChangeBlock(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEYS.autoCommitByVault) listener() }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}
