// When and how the text on New Note gets into its file: once typing rests, on ⌘S,
// again after a failure, and on the way out. See docs/contracts/DURABILITY.md.
//
// To-dos are never saved by themselves: `todos.create` appends, so a second try
// would add every task again.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import type { CapabilityActor } from '@/services/lego_blocks/integrations/capabilityRegistryBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import {
  noteEditorBodyBlock,
  rebaseBufferOntoWriteBlock,
  saveRetryDelayBlock,
  shouldFlushOnTeardownBlock,
  shouldRequestSaveBlock,
  splitTodoItemsBlock,
  type NoteKindBlock,
  type NoteSaveStateBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'
import { invokeCapabilityOrThrow } from '@/services/orchestrators/capabilityRouterOrch'
import { getThoughtForEdit, saveThoughtEdit, ThoughtConflictError } from '@/services/orchestrators/thoughtsOrch'

/** Long enough that a pause in typing does not write, short enough that
 *  stepping away for a moment leaves the note on disk. */
export const AUTO_SAVE_DEBOUNCE_MS_BLOCK = 1200
const TASKS_SAVED_SHOWN_MS = 1600

const NOTE_ACTOR: CapabilityActor = { kind: 'human', id: 'ui.new-note' }
const TASKS_ACTOR: CapabilityActor = { kind: 'human', id: 'ui.new-note.todos' }

/** What is saved with the text. */
export interface NoteToSaveBlock {
  kind: NoteKindBlock
  /** Null while a folder, a name or a day is missing. */
  targetPath: string | null
  filename: string
  todoDate: string
  emotions: string[]
  tags: string[]
}

export type NoteSavingBlock = ReturnType<typeof useNoteSavingBlock>

export function useNoteSavingBlock({ note, text, file, journals, destination, setFilename, setError, setMessage }: {
  note: NoteToSaveBlock
  text: NoteTextBlock
  file: NoteFileBlock
  journals: NoteJournalsBlock
  destination: NoteDestinationBlock
  setFilename: (name: string) => void
  setError: (reason: string | null) => void
  setMessage: (message: string | null) => void
}) {
  const { content, contentRef, editorBody, lastKeyAtRef, savedRef } = text
  const { targetPath } = note
  const isTodo = note.kind === 'todo'

  const [saving, setSaving] = useState(false)
  /** Saves that failed one after the other. State, because the next try waits for it. */
  const [failures, setFailures] = useState(0)
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [tasksSavedAt, setTasksSavedAt] = useState<number | null>(null)
  useEffect(() => {
    if (tasksSavedAt === null) return
    const timer = window.setTimeout(() => setTasksSavedAt(null), TASKS_SAVED_SHOWN_MS)
    return () => window.clearTimeout(timer)
  }, [tasksSavedAt])

  const todoItemCount = useMemo(() => splitTodoItemsBlock(editorBody).length, [editorBody])
  const canSave = targetPath !== null && !saving
    && (isTodo ? todoItemCount > 0 : editorBody.trim() !== '' && !file.loading)
  const isDirty = !isTodo && content.trim().length > 0 && content !== savedRef.current
  const state: NoteSaveStateBlock = saving
    ? 'saving'
    : isDirty
      ? (failures > 0 ? 'failed' : 'dirty')
      : savedRef.current ? 'saved' : 'idle'

  const addTasks = async (submitted: string, items: string[]) => {
    const data = await invokeCapabilityOrThrow({
      capability: 'todos.create',
      input: { folderPath: destination.path, date: note.todoDate, items },
      actor: TASKS_ACTOR,
    })
    // What was sent, which is not what is on screen if typing went on.
    journals.addedTasksRef.current = submitted
    if (contentRef.current === submitted) journals.tasks.resolve()
    setMessage(`${data.items_added} task${data.items_added !== 1 ? 's' : ''} saved to ${data.output_path}.`)
    setTasksSavedAt(Date.now())
  }

  const writeNote = async (submitted: string, path: string, kind: Exclude<NoteKindBlock, 'todo'>) => {
    const version = file.known?.path === path ? file.known.version : null
    const { output_path: written } = version?.hash
      ? await saveThoughtEdit({ path, content: submitted, baseMtime: version.mtime, baseHash: version.hash })
      : await invokeCapabilityOrThrow({
        capability: 'thoughts.create',
        input: {
          folder_path: destination.path,
          filename: note.filename,
          content: submitted,
          title: null,
          date_header: false,
          emotions: note.emotions,
          tags: note.tags,
          note_kind: kind,
        },
        actor: NOTE_ACTOR,
      })

    // Read back: the save writes frontmatter of its own, and the next conflict
    // check needs this version. Typing went on meanwhile, so it is joined in.
    const onDisk = await getThoughtForEdit(written)
    const next = rebaseBufferOntoWriteBlock({ submitted, onDisk: onDisk.content, current: contentRef.current })
    file.hold(written, onDisk, next)
    if (failures > 0) setError(null)
    setSaveError(null)
    setLastSavedAt(Date.now())
    // Read back at its place is the only ground for forgetting a draft.
    if (next === onDisk.content) journals.note.resolve()
    else journals.note.record({ content: next, targetPath: written, createdTarget: file.createdHereRef.current })
    // No message: the title bar says "Saved", and a banner would push the page down at every pause.
  }

  /** The name was taken while this note was unwritten: by another window, another
   *  device or by hand. Creating it can never succeed. The two are different notes,
   *  so this one takes the next free name, and auto-save writes it there. */
  const takeNextName = async (error: unknown): Promise<boolean> => {
    if (file.known?.version || !(error instanceof Error) || !error.message.startsWith('File already exists')) return false
    const taken = note.filename
    const free = await findFreeNoteFilenameBlock(destination.path, taken).catch(() => null)
    if (!free || free === taken) return false
    setFilename(free)
    setSaveError(null)
    setFailures(0)
    setMessage(`${taken} was already taken, so this note is ${free}.`)
    return true
  }

  const save = async () => {
    // The text as it is now: the page is told it only when typing rests.
    const submitted = text.textNow()
    const items = isTodo ? splitTodoItemsBlock(noteEditorBodyBlock(submitted, parseNoteCanvasBlock)) : []
    if (!targetPath || (isTodo ? items.length === 0 : file.loading || !submitted.trim())) return

    setSaving(true)
    // A retry is nobody's action, so it leaves the notice on screen.
    if (failures === 0) { setError(null); setMessage(null) }
    try {
      if (note.kind === 'todo') await addTasks(submitted, items)
      else await writeNote(submitted, targetPath, note.kind)
      setFailures(0)
      destination.rememberUse(destination.segments)
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error'
      if (isTodo) {
        // To-dos have no status line, so theirs is a notice.
        setError(reason)
      } else {
        if (await takeNextName(error)) return
        // Something else wrote the file, or only touched it (iCloud does). What
        // is typed goes onto its text; the retry below writes the two.
        if (error instanceof ThoughtConflictError) {
          const onDisk = { content: error.currentContent, mtime: error.currentMtime, hash: error.currentHash }
          file.hold(targetPath, onDisk, rebaseBufferOntoWriteBlock({
            submitted: savedRef.current, onDisk: onDisk.content, current: contentRef.current,
          }))
        }
        setSaveError(reason)
      }
      setFailures(count => count + 1)
    } finally {
      setSaving(false)
    }
  }
  const saveRef = useRef(save)
  saveRef.current = save

  /** ⌘S: now, instead of when typing rests. Silent when there is nothing to do:
   *  a reflex that raises an error teaches people to stop pressing it. */
  const requestSave = async () => {
    if (shouldRequestSaveBlock({
      makeThisTodo: isTodo,
      content: contentRef.current,
      base: savedRef.current,
      saving,
      loadingTargetContent: file.loading,
      canSave,
      todoItemCount,
      lastTodoSubmit: journals.addedTasksRef.current,
    })) await saveRef.current()
  }

  useEffect(() => {
    if (!isDirty || !canSave) return
    // Counted from the last key, also from one this page was not drawn for.
    let timer = 0
    const saveWhenQuiet = () => {
      const quietIn = lastKeyAtRef.current + AUTO_SAVE_DEBOUNCE_MS_BLOCK - Date.now()
      if (quietIn > 0) timer = window.setTimeout(saveWhenQuiet, quietIn)
      else void saveRef.current()
    }
    const sinceKey = Date.now() - lastKeyAtRef.current
    timer = window.setTimeout(saveWhenQuiet, sinceKey < AUTO_SAVE_DEBOUNCE_MS_BLOCK ? AUTO_SAVE_DEBOUNCE_MS_BLOCK - sinceKey : AUTO_SAVE_DEBOUNCE_MS_BLOCK)
    return () => window.clearTimeout(timer)
  }, [canSave, isDirty, content, lastKeyAtRef])

  // A failed save is tried again, later each time, until the text is on disk.
  // The timer is there only while a failure is (docs/contracts/ENERGY.md).
  useEffect(() => {
    if (!isDirty || !canSave) return
    const delay = saveRetryDelayBlock(failures)
    if (delay === 0) return
    const timer = window.setTimeout(() => { void saveRef.current() }, delay)
    return () => window.clearTimeout(timer)
  }, [canSave, failures, isDirty])

  // On the way out. When only the page goes the app still runs, so the write
  // ends; when the window goes nothing waits for it, and the journal has the text.
  const isTodoRef = useRef(isTodo)
  isTodoRef.current = isTodo
  useEffect(() => {
    const flush = () => {
      if (shouldFlushOnTeardownBlock({
        makeThisTodo: isTodoRef.current,
        content: contentRef.current,
        base: savedRef.current,
      })) void saveRef.current()
    }
    window.addEventListener('beforeunload', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [contentRef, savedRef])

  return {
    save,
    /** The save of the latest render, for what runs later than its own. */
    saveRef,
    requestSave,
    saving,
    canSave,
    state,
    hasFailed: failures > 0,
    /** The text reached a file another way. */
    forgetFailures: useCallback(() => setFailures(0), []),
    lastSavedAt,
    saveError,
    todoItemCount,
    tasksJustSaved: tasksSavedAt !== null,
  }
}
