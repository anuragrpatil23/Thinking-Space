// A large file that follows something changing all the time is written now and then, not at each change, and
// always when the app is left: behind other windows, closed or quit. For what can be made again only: a crash
// loses what waited.

import { beforeQuitBlock } from '@/services/lego_blocks/units/beforeQuitBlock'

export interface RareWriteBlock {
  /** There is something to write: at once when the last time is long enough ago, and then this waits for it. */
  ask(): Promise<void>
  /** Write what waits now. Settles when nothing is being written. */
  flush(): Promise<void>
  /** What waits is not wanted any more. */
  drop(): void
}

/** `everyMs`: at most this often while the app is used. `hiddenMs`: and this often when it goes behind. */
export function rareWriteBlock(write: () => Promise<void>, { everyMs, hiddenMs }: { everyMs: number; hiddenMs: number }): RareWriteBlock {
  let isWaiting = false
  let isListening = false
  let lastAt = -Infinity
  let timer: ReturnType<typeof setTimeout> | null = null
  let writing: Promise<void> = Promise.resolve()

  const drop = () => {
    isWaiting = false
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  const flush = (): Promise<void> => {
    if (!isWaiting) return writing
    drop()
    lastAt = Date.now()
    // One after another: two at once would write over each other
    writing = writing.then(write).catch((error: unknown) => { console.warn('[rareWrite] could not be written', error) })
    return writing
  }
  const listen = () => {
    if (isListening) return
    isListening = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && Date.now() - lastAt >= hiddenMs) void flush()
    })
    window.addEventListener('pagehide', () => { void flush() })
    beforeQuitBlock(flush)
  }
  return {
    ask() {
      isWaiting = true
      // The command line has no window, and ends when it is done: nothing can wait there
      if (typeof document === 'undefined') return flush()
      listen()
      const wait = lastAt + everyMs - Date.now()
      if (wait <= 0) return flush()
      timer ??= setTimeout(() => { void flush() }, wait)
      return Promise.resolve()
    },
    flush,
    drop,
  }
}
