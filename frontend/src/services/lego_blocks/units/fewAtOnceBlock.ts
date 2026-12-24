/**
 * Runs what it is given at most `limit` at a time; the rest waits its turn. For many questions to a
 * disk that answers in the order it was asked: what a person opens meanwhile must not stand behind
 * all of them (docs/reference/blocks/weak-computers.md).
 */
export function fewAtOnceBlock(limit: number): <T>(run: () => Promise<T>) => Promise<T> {
  let free = limit
  const waiting: Array<() => void> = []
  return async run => {
    if (free > 0) free -= 1
    else await new Promise<void>(resolve => waiting.push(resolve))
    try {
      return await run()
    } finally {
      const next = waiting.pop()
      if (next) next()
      else free += 1
    }
  }
}
