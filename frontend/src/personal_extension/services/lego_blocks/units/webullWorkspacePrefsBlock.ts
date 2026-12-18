// The F9 workspace's choices kept in this browser: the company order, and whether closed positions show.

const Webull_COMPANY_ORDER_STORAGE_KEY_BLOCK = 'webull_workspace_company_order_v1'
const Webull_ARCHIVED_DEFAULT_STORAGE_KEY_BLOCK = 'webull_workspace_show_archived_default_v1'
const Webull_ARCHIVED_OVERRIDES_STORAGE_KEY_BLOCK = 'webull_workspace_archived_overrides_v1'

export function readPersistedShowArchivedDefaultBlock(): boolean {
  if (typeof window === 'undefined') return false
  const raw = window.localStorage.getItem(Webull_ARCHIVED_DEFAULT_STORAGE_KEY_BLOCK)
  if (raw === null) return false
  return raw === '1'
}

export function writePersistedShowArchivedDefaultBlock(value: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(Webull_ARCHIVED_DEFAULT_STORAGE_KEY_BLOCK, value ? '1' : '0')
  } catch {
    // ignore
  }
}

export function readPersistedArchivedOverridesBlock(): Record<string, boolean> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(Webull_ARCHIVED_OVERRIDES_STORAGE_KEY_BLOCK)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, boolean> = {}
    for (const [ticker, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'boolean') out[ticker.toUpperCase()] = value
    }
    return out
  } catch {
    return {}
  }
}

export function writePersistedArchivedOverridesBlock(overrides: Record<string, boolean>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(Webull_ARCHIVED_OVERRIDES_STORAGE_KEY_BLOCK, JSON.stringify(overrides))
  } catch {
    // ignore
  }
}

export function readPersistedCompanyOrderBlock(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(Webull_COMPANY_ORDER_STORAGE_KEY_BLOCK)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
  } catch {
    return []
  }
}

export function writePersistedCompanyOrderBlock(order: string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(Webull_COMPANY_ORDER_STORAGE_KEY_BLOCK, JSON.stringify(order))
  } catch {
    // ignore quota / disabled storage errors
  }
}
