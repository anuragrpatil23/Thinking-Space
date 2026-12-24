// Recovery journal for drawings. See docs/contracts/DURABILITY.md.
//
// Same guarantee as the note composer's journal — annotations are never only in
// the canvas — but it stores a *delta* against the drawing as loaded rather
// than the scene. Measured on the file this was written for:
//
//   whole scene            3,030,148 bytes per write
//   delta, 20 strokes in      71,525 bytes per write
//
// Writing 3MB on a timer would be the stutter; 71KB is not.
//
// Cadence is a trailing debounce, which is also what keeps it off the stroke
// path. A stroke in progress emits a continuous change stream, so the timer
// keeps resetting and never fires mid-stroke — the journal runs in the pause
// after you lift the pen. That is a stronger guarantee than checking an
// `isDrawing` flag, because it cannot be wrong about what a stroke is.

import { useCallback, useEffect, useMemo, useRef } from 'react'

import {
  computeExcalidrawDeltaBlock,
  excalidrawDeltaHasWorkBlock,
  type ExcalidrawElementLikeBlock,
} from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import {
  createDraftIdBlock,
  type NoteDraftEntryBlock,
} from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { onLeavingAppBlock } from '@/services/lego_blocks/units/leavingAppBlock'
import {
  resolveDraftBlock,
  writeDurableDraftBlock,
  writeHotDraftBlock,
} from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'

/** Long enough that a normal drawing rhythm never trips it mid-stroke, short
 *  enough that a crash costs one pause's worth of annotation. */
export const EXCALIDRAW_JOURNAL_DEBOUNCE_MS_BLOCK = 900
/** Handwriting may never pause that long: then the draft is written this long after its first stroke. */
export const EXCALIDRAW_JOURNAL_LONGEST_WAIT_MS_BLOCK = 2000

export interface ExcalidrawDraftJournalBlock {
  /** Point the journal at a document and its on-disk elements. Call when a
   *  drawing loads; resets everything the delta is measured against. */
  setBaseline: (targetPath: string, elements: readonly ExcalidrawElementLikeBlock[]) => void
  /** Note that the scene changed. Cheap — the work happens on the debounce. */
  noteSceneChanged: () => void
  /** Write now, skipping the debounce. Hot tier is synchronous. */
  flushSync: () => void
  /** Forget the draft. Only once a save's read-back confirms the write. */
  resolve: () => void
  /** This drawing now holds the strokes of an earlier session's draft, which is forgotten together with this one. */
  adopt: (id: string) => void
}

export function useExcalidrawDraftJournalBlock(
  getElements: () => readonly ExcalidrawElementLikeBlock[] | null,
): ExcalidrawDraftJournalBlock {
  const draftIdRef = useRef(createDraftIdBlock())
  const targetPathRef = useRef<string | null>(null)
  const baselineRef = useRef<readonly ExcalidrawElementLikeBlock[]>([])
  const timerRef = useRef<number | null>(null)
  /** When the first change was made that is in no draft yet. */
  const waitingSinceRef = useRef(0)
  const adoptedRef = useRef<string[]>([])

  const buildEntry = useCallback((): NoteDraftEntryBlock | null => {
    const targetPath = targetPathRef.current
    if (!targetPath) return null
    const current = getElements()
    if (!current) return null
    const delta = computeExcalidrawDeltaBlock(baselineRef.current, current)
    // Nothing the user did — do not write, and do not leave a stale entry
    // claiming work that no longer exists.
    if (!excalidrawDeltaHasWorkBlock(baselineRef.current, delta)) return null
    return {
      id: draftIdRef.current,
      kind: 'excalidraw-delta',
      targetPath,
      content: JSON.stringify(delta),
      updatedAt: new Date().toISOString(),
      createdTarget: false,
    }
  }, [getElements])

  const write = useCallback((entry: NoteDraftEntryBlock | null) => {
    if (!entry) return
    writeHotDraftBlock(entry)
    void writeDurableDraftBlock(entry)
  }, [])

  const setBaseline = useCallback((
    targetPath: string,
    elements: readonly ExcalidrawElementLikeBlock[],
  ) => {
    // A new document is a new draft: reusing the id would let one drawing's
    // annotations be offered as another's. The same document, saved a moment
    // ago, keeps its timer: a stroke drawn during that save is waiting on it.
    if (targetPathRef.current !== targetPath) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      draftIdRef.current = createDraftIdBlock()
      // Put back into the other drawing and not saved there: still its draft.
      adoptedRef.current = []
    }
    targetPathRef.current = targetPath
    baselineRef.current = elements
  }, [])

  const noteSceneChanged = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    else waitingSinceRef.current = Date.now()
    const longest = waitingSinceRef.current + EXCALIDRAW_JOURNAL_LONGEST_WAIT_MS_BLOCK - Date.now()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      write(buildEntry())
    }, Math.max(0, Math.min(EXCALIDRAW_JOURNAL_DEBOUNCE_MS_BLOCK, longest)))
  }, [buildEntry, write])

  const flushSync = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const entry = buildEntry()
    // Hot tier first and synchronously — the only part that survives a
    // `pagehide`, where async work is dropped.
    if (entry) writeHotDraftBlock(entry)
    if (entry) void writeDurableDraftBlock(entry)
  }, [buildEntry])

  const resolve = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const id = draftIdRef.current
    // The saved scene becomes the new baseline, so the next delta measures from
    // what is now on disk rather than re-reporting work already written.
    const current = getElements()
    if (current) baselineRef.current = current
    for (const done of [id, ...adoptedRef.current.splice(0)]) void resolveDraftBlock(done)
  }, [getElements])

  const adopt = useCallback((id: string) => { adoptedRef.current.push(id) }, [])

  useEffect(() => {
    const onExit = () => { flushSync() }
    // Only a change that is still waiting for its timer: what was drawn before is written.
    const off = onLeavingAppBlock(() => { if (timerRef.current !== null) flushSync() })
    const api = (window as unknown as {
      electronAPI?: { onFlushBeforeQuit?: (handler: (done: () => void) => void) => () => void }
    }).electronAPI
    const offQuit = api?.onFlushBeforeQuit?.((done) => { flushSync(); done() })
    return () => {
      off()
      offQuit?.()
      onExit()
    }
  }, [flushSync])

  // One object for as long as the drawing is open. The page points the journal at the file from an
  // effect that depends on it: a new object each time ran that again, and cancelled the first stroke's timer.
  return useMemo(
    () => ({ setBaseline, noteSceneChanged, flushSync, resolve, adopt }),
    [adopt, flushSync, noteSceneChanged, resolve, setBaseline],
  )
}
