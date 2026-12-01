// Extension point for the explorer: an optional module can show a short text
// beside a folder's name. The name, path and actions stay the folder's own.
//
// Modules opt in by file name: any `*.explorerFolderLabels.ts` under src/ is
// imported when the explorer first shows, and registers a provider on import.
// When no such module exists the glob is empty and nothing shows.

export interface ExplorerFolderLabelProviderBlock {
  id: string
  /** Called while rows render, so it must be quick; null for no label. The path is relative to the vault. */
  label: (folderPath: string) => string | null
  /** The provider calls onChange when its labels change; returns an unsubscribe. */
  subscribe?: (onChange: () => void) => () => void
}

const providers = new Map<string, { provider: ExplorerFolderLabelProviderBlock; unsubscribe: (() => void) | null }>()
const listeners = new Set<() => void>()
let version = 0

function notifyBlock(): void {
  version += 1
  for (const listener of listeners) listener()
}

export function registerExplorerFolderLabelProviderBlock(provider: ExplorerFolderLabelProviderBlock): () => void {
  providers.get(provider.id)?.unsubscribe?.()
  providers.set(provider.id, { provider, unsubscribe: provider.subscribe?.(notifyBlock) ?? null })
  notifyBlock()
  return () => {
    const entry = providers.get(provider.id)
    if (entry?.provider !== provider) return
    entry.unsubscribe?.()
    providers.delete(provider.id)
    notifyBlock()
  }
}

/** Whether any module adds labels, so the explorer only offers to hide them when there can be some. */
export function hasExplorerFolderLabelProvidersBlock(): boolean {
  return providers.size > 0
}

/** The first label any provider has for a folder, or null. */
export function explorerFolderLabelBlock(folderPath: string): string | null {
  for (const { provider } of providers.values()) {
    try {
      const label = provider.label(folderPath)
      if (label) return label
    } catch {
      // A broken provider must never break the explorer.
    }
  }
  return null
}

export function subscribeExplorerFolderLabelsBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function explorerFolderLabelsVersionBlock(): number {
  return version
}

let loadStarted = false

/** Import the opt-in provider modules once. Safe to call on every mount. */
export function ensureExplorerFolderLabelProvidersBlock(): void {
  if (loadStarted) return
  loadStarted = true
  const modules = import.meta.glob('/src/**/*.explorerFolderLabels.ts')
  for (const load of Object.values(modules)) {
    void load().catch(() => { /* an optional module failed to load; the explorer carries on */ })
  }
}
