import { useCallback, useRef, useState } from 'react'

export interface UseTabTaskBlock<Args extends unknown[], Result> {
  /** Start the work. Returns its result, or null when it failed. */
  run: (...args: Args) => Promise<Result | null>
  busy: boolean
  /** The last result, until the next run finishes. */
  result: Result | null
  /** Why the last run failed, in plain words; null after a success. */
  error: string | null
  /** Forget the last result and error. */
  reset: () => void
}

/**
 * Wraps something slow a button starts (asking the AI, reading a web page,
 * calling a service) so the screen can show it working, its answer, or why it
 * failed, without hand-written loading flags:
 *
 *   const summary = useTabTaskBlock((text: string) => askAi(`Summarise:\n${text}`))
 *   <Button disabled={summary.busy} onClick={() => summary.run(note)}>Summarise</Button>
 *
 * A run started while another is going replaces it: only the newest answer shows.
 */
export function useTabTaskBlock<Args extends unknown[], Result>(
  work: (...args: Args) => Promise<Result>,
): UseTabTaskBlock<Args, Result> {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const workRef = useRef(work)
  workRef.current = work
  const latestRun = useRef(0)

  const run = useCallback(async (...args: Args): Promise<Result | null> => {
    latestRun.current += 1
    const mine = latestRun.current
    setBusy(true)
    setError(null)
    try {
      const value = await workRef.current(...args)
      if (mine === latestRun.current) {
        setResult(value)
        setBusy(false)
      }
      return value
    } catch (cause) {
      if (mine === latestRun.current) {
        setError(cause instanceof Error ? cause.message : String(cause))
        setBusy(false)
      }
      return null
    }
  }, [])

  const reset = useCallback(() => {
    latestRun.current += 1
    setBusy(false)
    setResult(null)
    setError(null)
  }, [])

  return { run, busy, result, error, reset }
}
