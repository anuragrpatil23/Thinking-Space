// Gets an open drawing into its file, and keeps a draft of its strokes until it
// is there. The text of a note is useDocumentTextSaveBlock's. See
// docs/contracts/DURABILITY.md.
//
// A drawing's changes are on its canvas, not in a text, so it has its own save:
// two seconds after the last change, refused by itself when most of the drawing
// is gone (excalidrawSaveGuardBlock), and never over what something else wrote.

import { useCallback, useEffect, useRef, useState } from 'react'

import { useAnnotationRecoveryBlock } from '@/components/lego_blocks/hooks/shared/useAnnotationRecoveryBlock'
import { useDrawingCrashMarkerBlock } from '@/components/lego_blocks/hooks/shared/useDrawingCrashMarkerBlock'
import { useExcalidrawDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawDraftJournalBlock'
import type { OpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { useSaveByItselfBlock } from '@/components/lego_blocks/hooks/shared/useSaveByItselfBlock'
import { yieldToNextFrame } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import {
  excalidrawSaveGuardBlock,
  excalidrawTextCharsBlock,
  type ExcalidrawSaveTriggerBlock,
} from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import {
  excalidrawSceneMarkBlock,
  type ExcalidrawElementLikeBlock,
} from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import {
  parseExcalidrawSceneRawBlock,
  type ParsedExcalidrawScene,
} from '@/services/lego_blocks/units/excalidrawSceneReadBlock'
import {
  MarkdownDocumentConflictError,
  readMarkdownDocument,
  saveMarkdownDocument,
} from '@/services/orchestrators/markdownDocumentsOrch'

export function useDrawingSaveBlock({ path, isExcalidrawDoc, isEditing, isIosSurface, file, onSaved }: {
  path: string
  isExcalidrawDoc: boolean
  isEditing: boolean
  isIosSurface: boolean
  file: OpenFileBlock
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
}) {
  const {
    content, setContent, setDraft, baseMtime, setBaseMtime, setBaseCtime, baseHash, setBaseHash, setSizeBytes,
    loading, error, saving, setSaving, setSaveError, conflict, setConflict, setLastSavedAt,
  } = file
  const sceneRef = useRef<ParsedExcalidrawScene | null>(null)
  const apiRef = useRef<ExcalidrawCanvasApiBlock | null>(null)
  const ignoreInitialChangeRef = useRef(true)
  const [hasChanges, setHasChanges] = useState(false)
  /** Set when the shrink guard refuses an auto-save. Auto-save must not simply
   *  retry on its timer — the scene has not changed, so it would fail again
   *  every 2 seconds forever, burning a wakeup each time (ENERGY contract) and
   *  re-raising the same banner. Cleared by the next real scene change, which
   *  is new information and worth one more attempt. */
  const [autoSaveBlocked, setAutoSaveBlocked] = useState(false)
  /** Set by the save that runs: everything drawn is in the file. */
  const saveOkRef = useRef(false)
  /** The last save threw. */
  const failedRef = useRef(false)
  const saveRef = useRef<(trigger?: ExcalidrawSaveTriggerBlock) => Promise<void>>(async () => {})
  /** Elements in the drawing as it stands on disk, for the shrink guard.
   *
   *  `null` means "not counted yet"; the save path fills it lazily and then
   *  carries it forward from its own writes, so a document is parsed for this
   *  at most once per open. Reset when the document changes.
   *
   *  Staleness after an *external* edit is deliberate and harmless: a stale
   *  count only makes the guard more or less strict, and a genuine external
   *  edit is caught by the mtime/hash conflict check regardless. */
  const baselineCountRef = useRef<number | null>(null)
  /** Text characters in the drawing as it stands on disk. Counted alongside the
   *  element count and carried forward the same way. */
  const baselineTextCharsRef = useRef<number | null>(null)

  // Annotations are never only in the canvas. See docs/contracts/DURABILITY.md.
  // Independent of auto-save, which decides when the *file*
  // is written, not whether a second copy of the work exists.
  const journal = useExcalidrawDraftJournalBlock(useCallback(() => {
    const api = apiRef.current
    if (!api) return null
    return api.getSceneElementsBlock() as unknown as ExcalidrawElementLikeBlock[]
  }, []))

  const { noteEditRequested, noteCanvasApi, settleCrashMarker, leaveCrashMarker } = useDrawingCrashMarkerBlock({ path, isExcalidrawDoc, isEditing })

  const handleSceneChange = useCallback((scene: ParsedExcalidrawScene) => {
    if (!isIosSurface) {
      sceneRef.current = scene
    }

    if (ignoreInitialChangeRef.current) {
      ignoreInitialChangeRef.current = false
      return
    }

    setHasChanges(true)
    // New information: worth one more attempt if the guard refused the last one.
    setAutoSaveBlocked(false)
    // Trailing debounce inside — a stroke in progress keeps resetting it, so
    // this never runs mid-stroke.
    journal.noteSceneChanged()
  }, [journal, isIosSurface])

  // A different document means a different baseline.
  useEffect(() => {
    baselineCountRef.current = null
    baselineTextCharsRef.current = null
  }, [path])

  const recovery = useAnnotationRecoveryBlock({
    path, isExcalidrawDoc, apiRef,
    onRestored: (draftId) => { journal.adopt(draftId); sceneRef.current = null; setHasChanges(true); setAutoSaveBlocked(false) },
    onFailed: setSaveError,
  })

  // Point the journal at this drawing as it stands on disk. Everything the
  // journal stores is measured against these elements, so recovery is "the
  // file, plus what you did to it".
  useEffect(() => {
    if (!isExcalidrawDoc || content === null) return
    const elements = parseExcalidrawSceneRawBlock(content)?.elements
    if (!elements) return
    journal.setBaseline(path, elements as unknown as ExcalidrawElementLikeBlock[])
  }, [content, journal, isExcalidrawDoc, path])

  const handleApiChange = useCallback((api: ExcalidrawCanvasApiBlock | null) => {
    apiRef.current = api
    noteCanvasApi(api !== null)
  }, [noteCanvasApi])

  const save = async (trigger: ExcalidrawSaveTriggerBlock = 'explicit') => {
    if (baseMtime === null || !isEditing || !hasChanges) return

    let didSave = false
    setSaving(true)
    setSaveError(null)
    setConflict(null)

    try {
      if (content === null) return
      const sceneForSave = sceneRef.current ?? (() => {
        const api = apiRef.current
        if (!api) return null
        return {
          elements: api.getSceneElementsBlock() as unknown[],
          appState: api.getAppStateBlock(),
          files: api.getFilesBlock(),
        } satisfies ParsedExcalidrawScene
      })()
      if (!sceneForSave) return
      const savedMark = excalidrawSceneMarkBlock(sceneForSave.elements)

      // Refuse to write a drawing that lost most of itself. The elements above
      // can come from `api.getSceneElementsBlock()`, and `api_attached` is
      // exactly the stage the app has been observed dying at on iPad — API
      // attached, scene not necessarily populated. See
      // docs/contracts/DURABILITY.md.
      //
      // Counted once per document open, then carried forward from our own
      // writes. Re-parsing here would put a multi-megabyte `JSON.parse` on
      // every auto-save — 4.59M characters for the drawing this guard was
      // written for — on the device that is already running out of memory.
      if (baselineCountRef.current === null) {
        const parsed = parseExcalidrawSceneRawBlock(content)
        baselineCountRef.current = parsed?.elements.length ?? 0
        baselineTextCharsRef.current = excalidrawTextCharsBlock(
          (parsed?.elements ?? []) as ReadonlyArray<{ type?: unknown; text?: unknown }>,
        )
      }
      const baselineElementCount = baselineCountRef.current
      const nextTextChars = excalidrawTextCharsBlock(
        sceneForSave.elements as ReadonlyArray<{ type?: unknown; text?: unknown }>,
      )
      const verdict = excalidrawSaveGuardBlock({
        baselineElementCount,
        nextElementCount: sceneForSave.elements.length,
        baselineTextChars: baselineTextCharsRef.current ?? undefined,
        nextTextChars,
        trigger,
      })
      if (!verdict.allow) {
        setSaveError(verdict.reason)
        if (trigger === 'auto') setAutoSaveBlocked(true)
        // Deliberately leaves `hasChanges` set: the scene in memory
        // still differs from disk, and clearing the flag here would mean a
        // later, correct save never fires.
        return
      }

      await yieldToNextFrame()
      // Already loaded: the canvas this scene came from runs on the same module.
      const { serializeExcalidrawScene } = await import('@/services/lego_blocks/integrations/excalidrawFileBlock')
      const contentToSave = serializeExcalidrawScene(content, sceneForSave)
      if (contentToSave === content) {
        setHasChanges(false)
        saveOkRef.current = true
        return
      }

      const result = await saveMarkdownDocument({
        path,
        content: contentToSave,
        baseMtime,
        baseHash,
        baseContent: content,
      })
      baselineCountRef.current = sceneForSave.elements.length
      baselineTextCharsRef.current = nextTextChars
      // A stroke drawn while the write ran is not in the file yet: it stays
      // unsaved and journalled, and the next auto-save takes it.
      const drawnSince = () => {
        const live = apiRef.current?.getSceneElementsBlock()
        return !!live && excalidrawSceneMarkBlock(live) !== savedMark
      }
      // The write landed, so the journalled delta is accounted for.
      if (!drawnSince()) journal.resolve()
      const reloaded = await readMarkdownDocument(path, { includeHash: false })
      setContent(reloaded.content)
      setDraft('')
      setBaseMtime(reloaded.mtime)
      setBaseCtime(reloaded.ctime)
      setBaseHash(reloaded.hash)
      setSizeBytes(reloaded.size)
      const more = drawnSince()
      setHasChanges(more)
      sceneRef.current = null
      settleCrashMarker()
      ignoreInitialChangeRef.current = !more
      onSaved?.(result)
      setLastSavedAt(Date.now())
      didSave = !more
    } catch (err) {
      failedRef.current = true
      if (err instanceof MarkdownDocumentConflictError) {
        setConflict(err)
        setSaveError(err.message)
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save file')
      }
    } finally {
      setSaving(false)
    }
    if (didSave) saveOkRef.current = true
  }
  saveRef.current = save

  useSaveByItselfBlock({
    wants: isEditing && isExcalidrawDoc && !loading && !error && baseMtime !== null
      && hasChanges && !saving && !conflict && !autoSaveBlocked,
    afterMs: 2000,
    save: async () => {
      failedRef.current = false
      await saveRef.current('auto')
      return !failedRef.current
    },
  })

  /** Saves what is drawn and not in the file. False: some of it still is not. */
  const saveNow = async (): Promise<boolean> => {
    if (!hasChanges) return true
    saveOkRef.current = false
    await saveRef.current('explicit')
    return saveOkRef.current
  }

  const forgetChanges = () => {
    setHasChanges(false)
    sceneRef.current = null
    ignoreInitialChangeRef.current = true
  }

  return {
    hasChanges,
    /** The offer to put back strokes of a session that ended before its save, or null. */
    recovery,
    handleSceneChange,
    handleApiChange,
    save,
    saveNow,
    /** The file is read anew: another canvas will come. */
    startOver: () => { forgetChanges(); apiRef.current = null },
    editRequested: () => { noteEditRequested(); forgetChanges(); apiRef.current = null },
    leave: () => { leaveCrashMarker(); forgetChanges() },
    takeOtherVersion: () => { settleCrashMarker(); forgetChanges() },
  }
}
