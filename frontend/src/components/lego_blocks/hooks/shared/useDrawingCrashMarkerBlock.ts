// Notes on the device how far opening a drawing for editing got, so that the
// next start can say what a crash happened in. Cleared once the canvas has
// stood for a moment, and on every ordinary way out.

import { useCallback, useEffect, useRef } from 'react'

import {
  clearExcalidrawCrashMarkerBlock,
  excalidrawMarkerActionBlock,
  markExcalidrawCrashStageBlock,
} from '@/services/lego_blocks/units/excalidrawCrashMarkerBlock'

export function useDrawingCrashMarkerBlock({ path, isExcalidrawDoc, isEditing }: {
  path: string
  isExcalidrawDoc: boolean
  isEditing: boolean
}) {
  const clearTimeoutRef = useRef<number | null>(null)
  const keepOnUnmountRef = useRef(false)
  /** Has the Excalidraw API attached for the document currently open?
   *
   *  The crash marker's whole meaning depends on this: a teardown after a
   *  successful attach is a normal close, a teardown before one is a mount that
   *  never finished. */
  const everAttachedRef = useRef(false)

  useEffect(() => {
    if (!isEditing || !isExcalidrawDoc) return
    markExcalidrawCrashStageBlock(path, 'editor_mounting')
  }, [isEditing, isExcalidrawDoc, path])

  useEffect(() => {
    return () => {
      if (clearTimeoutRef.current !== null) {
        window.clearTimeout(clearTimeoutRef.current)
        clearTimeoutRef.current = null
      }
      if (!keepOnUnmountRef.current) {
        clearExcalidrawCrashMarkerBlock()
      }
    }
  }, [])

  useEffect(() => { everAttachedRef.current = false }, [path])

  const noteEditRequested = useCallback(() => {
    if (!isExcalidrawDoc) return
    keepOnUnmountRef.current = true
    markExcalidrawCrashStageBlock(path, 'edit_requested')
  }, [isExcalidrawDoc, path])

  /** The canvas gave its API, or took it back. */
  const noteCanvasApi = useCallback((hasApi: boolean) => {
    if (!isExcalidrawDoc) return
    keepOnUnmountRef.current = true
    if (clearTimeoutRef.current !== null) {
      window.clearTimeout(clearTimeoutRef.current)
      clearTimeoutRef.current = null
    }
    if (!hasApi) {
      // A null arrives from two very different events, and this used to treat
      // them as one: the editor mounting before its API exists, and the editor
      // *unmounting* because the document was closed. `ExcalidrawDocumentBlock`
      // fires `onApiChange(null)` from an effect cleanup, so every clean exit
      // planted a fresh `editor_mounting` marker that nothing ever cleared —
      // and the next launch reported a crash that never happened.
      //
      // Whether the API ever attached is what separates them. Attached then
      // gone means the editor stabilised and is now closing normally; never
      // attached means we really are mid-mount, which is the state worth
      // recording. Confirmed against a session on 2026-08-22 that reported a
      // crash with no jetsam kill and a cleanly saved file.
      const decision = excalidrawMarkerActionBlock({
        hasApi: false,
        everAttached: everAttachedRef.current,
      })
      if (decision.action === 'clear') {
        everAttachedRef.current = false
        keepOnUnmountRef.current = false
        clearExcalidrawCrashMarkerBlock()
        return
      }
      markExcalidrawCrashStageBlock(path, decision.stage)
      return
    }
    everAttachedRef.current = true
    markExcalidrawCrashStageBlock(path, 'api_attached')
    clearTimeoutRef.current = window.setTimeout(() => {
      keepOnUnmountRef.current = false
      clearExcalidrawCrashMarkerBlock()
      clearTimeoutRef.current = null
    }, 2500)
  }, [isExcalidrawDoc, path])

  /** The drawing is safely in its file, or another version was taken. */
  const settleCrashMarker = useCallback(() => {
    keepOnUnmountRef.current = false
    clearExcalidrawCrashMarkerBlock()
  }, [])

  /** Editing ends the ordinary way. */
  const leaveCrashMarker = useCallback(() => {
    if (clearTimeoutRef.current !== null) {
      window.clearTimeout(clearTimeoutRef.current)
      clearTimeoutRef.current = null
    }
    settleCrashMarker()
  }, [settleCrashMarker])

  return { noteEditRequested, noteCanvasApi, settleCrashMarker, leaveCrashMarker }
}
