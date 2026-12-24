/* A value that changes faster than anyone can use it: the newest one, at most
   once per interval, handed over in a frame. No timer runs while nothing
   changes (docs/contracts/ENERGY.md). */
export interface PacedDeliveryBlock<T> {
  push: (value: T) => void
  /** Drops what waits. The next push is delivered at once. */
  reset: () => void
}

export function createPacedDeliveryBlock<T>(intervalMs: number, deliver: (value: T) => void): PacedDeliveryBlock<T> {
  let latest: { value: T } | null = null
  let lastAt = -Infinity
  let timer: number | null = null
  let frame: number | null = null

  const inFrame = () => {
    timer = null
    frame = window.requestAnimationFrame(() => {
      frame = null
      const next = latest
      latest = null
      if (!next) return
      lastAt = performance.now()
      deliver(next.value)
    })
  }

  return {
    push: (value) => {
      latest = { value }
      if (timer !== null || frame !== null) return
      const wait = lastAt + intervalMs - performance.now()
      if (wait > 0) timer = window.setTimeout(inFrame, wait)
      else inFrame()
    },
    reset: () => {
      if (timer !== null) window.clearTimeout(timer)
      if (frame !== null) window.cancelAnimationFrame(frame)
      timer = null
      frame = null
      latest = null
      lastAt = -Infinity
    },
  }
}
