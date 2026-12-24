// What the app's code expects of a page and node does not have: a localStorage,
// and in it the flags the caller set in the environment.

import { STORAGE_KEYS } from '../../src/services/lego_blocks/units/storageKeyBlock'

export function ensureRunnerEnvironment(): void {
  installLocalStorageShim()
  applyRunnerFeatureFlagsFromEnv()
}

export function installLocalStorageShim(): void {
  if (isUsableLocalStorage((globalThis as Record<string, unknown>).localStorage)) return
  Object.defineProperty(globalThis, 'localStorage', {
    value: new InMemoryLocalStorage(),
    configurable: true,
    enumerable: false,
    writable: false,
  })
}

function applyRunnerFeatureFlagsFromEnv(): void {
  const hasAgent = process.env.LTM_AGENT_CAPABILITIES_ENABLED !== undefined
  if (!hasAgent) return

  let flags = {
    agent_capabilities_enabled: false,
  }

  try {
    const existingRaw = globalThis.localStorage.getItem(STORAGE_KEYS.capabilityFeatureFlags)
    if (existingRaw) {
      const existing = JSON.parse(existingRaw) as Partial<typeof flags>
      flags = {
        agent_capabilities_enabled: existing.agent_capabilities_enabled ?? flags.agent_capabilities_enabled,
      }
    }
  } catch {
    // ignore malformed storage entry
  }

  flags.agent_capabilities_enabled = parseBooleanEnv(process.env.LTM_AGENT_CAPABILITIES_ENABLED)

  globalThis.localStorage.setItem(STORAGE_KEYS.capabilityFeatureFlags, JSON.stringify(flags))
}

function parseBooleanEnv(value: string | undefined): boolean {
  const normalized = (value || '').trim().toLowerCase()
  return normalized === '1'
    || normalized === 'true'
    || normalized === 'yes'
    || normalized === 'on'
}


class InMemoryLocalStorage {
  private readonly store = new Map<string, string>()

  get length(): number {
    return this.store.size
  }

  clear(): void {
    this.store.clear()
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null
  }

  key(index: number): string | null {
    if (index < 0 || index >= this.store.size) return null
    return [...this.store.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.store.delete(key)
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value)
  }
}

function isUsableLocalStorage(value: unknown): value is Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear'> {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.getItem === 'function'
    && typeof candidate.setItem === 'function'
    && typeof candidate.removeItem === 'function'
    && typeof candidate.clear === 'function'
}
