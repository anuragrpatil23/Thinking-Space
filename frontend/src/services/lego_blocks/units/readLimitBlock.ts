/** How long to wait for one file. The native read has no limit of its own: a file
 *  iCloud has not downloaded answers when it has come, which can be never. One that is on
 *  the device takes milliseconds, so this leaves time for a small download. */
const READ_LIMIT_MS = 15_000
/** Counted in steps, and a step that comes late counts as one: iOS holds the page still while the app is behind others,
 *  and one alarm for the whole time went off at the return, before the answers that had been held with it were heard. */
const STEP_MS = 1_000

export class NoAnswerError extends Error {}

/** `work`, or a failure after the limit. What `work` still brings later goes nowhere. */
export async function withinReadLimit<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    let left = READ_LIMIT_MS / STEP_MS
    const step = () => {
      if (--left > 0) timer = setTimeout(step, STEP_MS)
      else reject(new NoAnswerError(`No answer in ${READ_LIMIT_MS / 1000} seconds; it may not be downloaded yet`))
    }
    timer = setTimeout(step, STEP_MS)
  })
  try {
    return await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
  }
}
