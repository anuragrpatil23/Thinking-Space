import { useCallback, useRef, useState } from 'react'
import { dismissTabNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** From then on a wait is out of the ordinary, and a spinner alone looks stuck. */
const LONG_MS = 10_000
/** As long as any work of the app's own may take; it goes earlier, with the wait. */
const LONG_NOTICE_MS = 5 * 60_000

export interface TabTaskOptionsBlock<Args extends unknown[]> {
  /** What a long wait is for, in a sentence, said when it has gone on for ten seconds: "Still waiting for GitHub." */
  waitsFor?: string
  /**
   * For work on one of several things (a tile, a row): which one (`key`), and what is being done to it ("Storing…").
   * Work on two things goes on side by side; the same thing is not worked on twice at once.
   */
  on?: (...args: Args) => { key: string; says: string }
}

export interface UseTabTaskBlock<Args extends unknown[], Result> {
  /** Start the work. Returns its result, or null when it failed (or, with `on`, when that thing is being worked on already). */
  run: (...args: Args) => Promise<Result | null>
  busy: boolean
  /** With `on`: what is being done to each thing now, by its key. Show it on the thing itself: `<StateLineBlock kind="waiting" inline>`. */
  doing: Readonly<Record<string, string>>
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
 *   <Button busy={summary.busy} onClick={() => summary.run(note)}>Summarise</Button>
 *
 * A run started while another is going replaces it: only the newest answer shows.
 *
 * For what is done to one of many, where the button is gone once it is pressed
 * (a menu's entry) or the thing is the button (a tile), name the thing with `on`:
 *
 *   const work = useTabTaskBlock((id: string) => store(id), { on: id => ({ key: id, says: 'Storing…' }), waitsFor: 'Still waiting for iTerm.' })
 *   {work.doing[id] && <StateLineBlock kind="waiting" inline>{work.doing[id]}</StateLineBlock>}
 */
export function useTabTaskBlock<Args extends unknown[], Result>(
  work: (...args: Args) => Promise<Result>,
  options: TabTaskOptionsBlock<Args> = {},
): UseTabTaskBlock<Args, Result> {
  const [busy, setBusy] = useState(false)
  const [doing, setDoing] = useState<Record<string, string>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const workRef = useRef(work)
  workRef.current = work
  const optionsRef = useRef(options)
  optionsRef.current = options
  const latestRun = useRef(0)
  /** Not the state above: a second click can come before it is drawn. */
  const held = useRef(new Set<string>())

  const run = useCallback(async (...args: Args): Promise<Result | null> => {
    const { waitsFor, on } = optionsRef.current
    const thing = on?.(...args)
    if (thing && held.current.has(thing.key)) return null
    latestRun.current += 1
    const mine = latestRun.current
    setBusy(true)
    setError(null)
    if (thing) {
      held.current.add(thing.key)
      setDoing(current => ({ ...current, [thing.key]: thing.says }))
    }
    let notice: number | null = null
    const long = waitsFor ? setTimeout(() => { notice = showTabNoticeBlock({ text: waitsFor, durationMs: LONG_NOTICE_MS }) }, LONG_MS) : undefined
    try {
      const value = await workRef.current(...args)
      if (mine === latestRun.current) setResult(value)
      return value
    } catch (cause) {
      if (mine === latestRun.current) setError(cause instanceof Error ? cause.message : String(cause))
      return null
    } finally {
      clearTimeout(long)
      if (notice !== null) dismissTabNoticeBlock(notice)
      if (thing) {
        held.current.delete(thing.key)
        setDoing(({ [thing.key]: _done, ...rest }) => rest)
      }
      if (thing ? held.current.size === 0 : mine === latestRun.current) setBusy(false)
    }
  }, [])

  const reset = useCallback(() => {
    latestRun.current += 1
    // Work on a thing goes on, and goes on being shown.
    if (held.current.size === 0) setBusy(false)
    setResult(null)
    setError(null)
  }, [])

  return { run, busy, doing, result, error, reset }
}
