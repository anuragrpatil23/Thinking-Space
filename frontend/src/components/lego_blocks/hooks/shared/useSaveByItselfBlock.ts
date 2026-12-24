// When an open file saves by itself: soon after a change, and after a failure again and again, later
// each time, until it worked. See docs/contracts/DURABILITY.md.
//
// Each try is counted, and the count sets the next one. It used to be set by "saving" going on and
// off: a save that failed at once did both in one draw of the page, nothing seemed to have happened,
// and "Not saved — retrying" stood there while nothing tried (2026-12-24).

import { useCallback, useEffect, useRef, useState } from 'react'

import { saveRetryDelayBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { useVaultGoneBlock } from '@/services/lego_blocks/units/vaultGoneBlock'

/** Tries at once when what was in the way may be over: the folder is there again, or the person is back. */
export function useSaveWhenBackBlock(isWaiting: boolean, save: () => void) {
  const saveRef = useRef(save)
  saveRef.current = save

  useEffect(() => {
    if (!isWaiting) return
    const back = () => { if (document.visibilityState === 'visible') saveRef.current() }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [isWaiting])

  const isGone = useVaultGoneBlock() !== null
  const wasGone = useRef(isGone)
  useEffect(() => {
    if (wasGone.current && !isGone && isWaiting) saveRef.current()
    wasGone.current = isGone
  }, [isGone, isWaiting])
}

export function useSaveByItselfBlock({ wants, afterMs, save }: {
  /** Something is not in the file, nothing is saving it now, and it may be saved. */
  wants: boolean
  afterMs: number
  /** False when it failed. */
  save: () => Promise<boolean>
}) {
  const [{ tries, failures }, setCount] = useState({ tries: 0, failures: 0 })
  const saveRef = useRef(save)
  saveRef.current = save
  const run = useCallback(async () => {
    const isSaved = await saveRef.current().catch(() => false)
    setCount(last => ({ tries: last.tries + 1, failures: isSaved ? 0 : last.failures + 1 }))
  }, [])

  useEffect(() => {
    if (!wants) return
    const timer = window.setTimeout(() => { void run() }, failures > 0 ? saveRetryDelayBlock(failures) : afterMs)
    return () => window.clearTimeout(timer)
  }, [afterMs, failures, run, tries, wants])

  useSaveWhenBackBlock(wants && failures > 0, () => { void run() })
}
