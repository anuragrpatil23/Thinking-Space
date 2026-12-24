// A value that is good for a while and then gone. A date beside a module's value only says that it is too old to
// be read: the value stays in memory until the app is closed. Here it is let go of when its time is up.

export interface KeptForBlock<T> {
  /** The value while it is good, else null. */
  get(): T | null
  set(value: T): void
  clear(): void
}

export function keptForBlock<T>(ms: number): KeptForBlock<T> {
  let kept: { value: T; at: number } | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const clear = () => {
    kept = null
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  return {
    // By the clock too: a timer stands still while the computer sleeps
    get: () => (kept && Date.now() - kept.at < ms ? kept.value : null),
    set(value) {
      clear()
      kept = { value, at: Date.now() }
      timer = setTimeout(clear, ms)
      // The command line runs this code too, and must not wait for it before it ends
      ;(timer as { unref?: () => void }).unref?.()
    },
    clear,
  }
}
