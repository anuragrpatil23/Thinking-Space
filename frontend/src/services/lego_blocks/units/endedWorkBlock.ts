// Work that is sure to end: a fetch that never answers would hold its site, and everything behind it, for good.

/** How long work that was stopped may take to let go */
const STOP_GRACE_MS = 10_000

/** `work`, or an error once it has been stopped (`stopped`) for a while or has gone on longer than `limitMs`. */
export async function endedWorkBlock<R>(work: (signal: AbortSignal) => Promise<R>, stopped: AbortSignal, limitMs: number): Promise<R> {
  const item = new AbortController()
  const timers: Array<ReturnType<typeof setTimeout>> = []
  let stop = () => {}
  const end = new Promise<never>((_resolve, reject) => {
    stop = () => {
      item.abort()
      timers.push(setTimeout(() => reject(new Error('Stopped')), STOP_GRACE_MS))
    }
    if (stopped.aborted) stop()
    else stopped.addEventListener('abort', stop, { once: true })
    if (Number.isFinite(limitMs)) {
      timers.push(setTimeout(() => {
        reject(new Error('It took too long and was ended'))
        item.abort()
      }, limitMs))
    }
  })
  try {
    return await Promise.race([work(item.signal), end])
  } finally {
    stopped.removeEventListener('abort', stop)
    for (const t of timers) clearTimeout(t)
  }
}
