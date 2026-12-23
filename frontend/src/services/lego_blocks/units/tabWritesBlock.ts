// What every kit function that writes for a tab shares: one queue for a file, whichever
// function writes it, and one place that says a tab's data changed.

const writeChains = new Map<string, Promise<unknown>>()

/** Run `work` after every earlier write to `path` has finished. */
export function inTurnBlock<T>(path: string, work: () => Promise<T>): Promise<T> {
  const next = (writeChains.get(path) ?? Promise.resolve()).then(work, work)
  const settled = next.catch(() => undefined)
  writeChains.set(path, settled)
  void settled.then(() => {
    if (writeChains.get(path) === settled) writeChains.delete(path)
  })
  return next
}

const changeListeners = new Set<(tab: string) => void>()

/** Told the tab id after any write made for a tab. */
export function onTabWriteBlock(listener: (tab: string) => void): () => void {
  changeListeners.add(listener)
  return () => { changeListeners.delete(listener) }
}

export function announceTabWriteBlock(tab: string): void {
  for (const listener of [...changeListeners]) {
    try {
      listener(tab)
    } catch (error) {
      console.warn('[tabData] a change listener failed', error)
    }
  }
}

/** For tests: forget every queue. */
export function resetTabWriteTurnsBlock(): void {
  writeChains.clear()
}
