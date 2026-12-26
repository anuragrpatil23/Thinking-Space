// How the text on New Note gets into its file, and what is known of that. When it is
// saved by itself is `useNoteSaveTimesBlock`. See docs/contracts/DURABILITY.md.
//
// To-dos are never saved by themselves: `todos.create` appends, so a second try
// would add every task again.

import { isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import { useNoteDeletedBlock } from '@/components/lego_blocks/hooks/shared/useNoteDeletedBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import { useNoteSaveTimesBlock } from '@/components/lego_blocks/hooks/shared/useNoteSaveTimesBlock'
import { useNoteSaveRefusedBlock } from '@/components/lego_blocks/hooks/shared/useNoteSaveRefusedBlock'
import { useNoteWritesBlock } from '@/components/lego_blocks/hooks/shared/useNoteWritesBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import type { CapabilityActor } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import {
  noteEditorBodyBlock,
  rebaseBufferOntoWriteBlock,
  shouldRequestSaveBlock,
  splitTodoItemsBlock,
  type NoteKindBlock,
  type NoteSaveStateBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'
import { invokeCapabilityOrThrow } from '@/services/orchestrators/capabilityRouterOrch'
import { writeNoteOrch } from '@/services/orchestrators/writeNoteOrch'

const TASKS_SAVED_SHOWN_MS = 1600

const TASKS_ACTOR: CapabilityActor = { kind: 'human', id: 'ui.new-note.todos' }

/** True for a moment after each call. */
function useShortTick(): [boolean, () => void] {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    if (at === null) return
    const timer = window.setTimeout(() => setAt(null), TASKS_SAVED_SHOWN_MS)
    return () => window.clearTimeout(timer)
  }, [at])
  return [at !== null, useCallback(() => setAt(Date.now()), [])]
}

function saveStateOf({ saving, isDirty, hasFailed, isInFile }: Record<'saving' | 'isDirty' | 'hasFailed' | 'isInFile', boolean>): NoteSaveStateBlock {
  if (saving) return 'saving'
  if (isDirty) return hasFailed ? 'failed' : 'dirty'
  return isInFile ? 'saved' : 'idle'
}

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

export function useNoteSavingBlock({ note, text, file, journals, destination, setFilename, notices }: {
  note: NoteToSaveBlock
  text: NoteTextBlock
  file: NoteFileBlock
  journals: NoteJournalsBlock
  destination: NoteDestinationBlock
  setFilename: (name: string) => void
  notices: NoteNoticesBlock
}) {
  const { content, contentRef, editorBody, savedRef } = text
  const { setError, setMessage } = notices
  const { targetPath } = note
  const isTodo = note.kind === 'todo'

  const [saving, setSaving] = useState(false)
  /** Saves that failed one after the other. State, because the next try waits for it. */
  const [failures, setFailures] = useState(0)
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [tasksJustSaved, tickTasksSaved] = useShortTick()

  const todoItemCount = useMemo(() => splitTodoItemsBlock(editorBody).length, [editorBody])
  const canSave = targetPath !== null && !saving
    && (isTodo ? todoItemCount > 0 : editorBody.trim() !== '' && !file.loading)
  const isDirty = !isTodo && content.trim().length > 0 && content !== savedRef.current
  const state = saveStateOf({ saving, isDirty, hasFailed: failures > 0, isInFile: savedRef.current !== '' })

  const addTasks = async (items: string[]) => {
    const data = await invokeCapabilityOrThrow({
      capability: 'todos.create',
      input: { folderPath: destination.path, date: note.todoDate, items },
      actor: TASKS_ACTOR,
    })
    const left = file.tasksWereSent(items)
    if (left === '') journals.tasks.resolve()
    else journals.tasks.record({ content: left, targetPath, createdTarget: false })
    setMessage(`${data.items_added} task${data.items_added !== 1 ? 's' : ''} saved to ${data.output_path}.`)
    tickTasksSaved()
  }

  const writeNote = async (submitted: string, path: string, kind: Exclude<NoteKindBlock, 'todo'>) => {
    const known = file.knownRef.current
    const version = known?.path === path ? known.version : null
    const { path: written, onDisk } = await writeNoteOrch({
      path, version, kind, content: submitted, folder: destination.path, filename: note.filename, emotions: note.emotions, tags: note.tags,
    })
    // Typing went on meanwhile, so it is joined in.
    const next = rebaseBufferOntoWriteBlock({ submitted, onDisk: onDisk.content, current: contentRef.current })
    file.hold(written, onDisk, next)
    if (failures > 0) setError(null)
    setSaveError(null)
    setLastSavedAt(Date.now())
    // Read back at its place is the only ground for forgetting a draft.
    if (next === onDisk.content) journals.note.resolve()
    else journals.note.record({ content: next, targetPath: written, createdTarget: file.createdHereRef.current })
    if (version === null && isInHiddenFolderBlock(written)) setMessage(`Saved in ${written.slice(0, written.lastIndexOf('/'))}, a folder you hid.`)
    // Else no message: the title bar says "Saved", and a banner would push the page down at every pause.
  }

  const saveNow = async () => {
    // Moved or renamed a moment ago: this render still has the old place. The page saves again once it is drawn.
    if (!isTodo && file.knownRef.current?.path !== targetPath) return
    if (!file.isTextOf(isTodo)) return
    // The text as it is now, as is the version it is saved over: the text last drawn went over what another wrote
    // meanwhile, properties and all (2026-12-25).
    const submitted = contentRef.current
    const items = isTodo ? splitTodoItemsBlock(noteEditorBodyBlock(submitted, parseNoteCanvasBlock)) : []
    if (!targetPath || (isTodo ? items.length === 0 : file.loading || !submitted.trim())) return

    setSaving(true)
    // A retry is nobody's action, so it leaves the notice on screen.
    if (failures === 0) setError(null)
    // A note saves by itself, so its save takes no message away. To-dos are sent by a person.
    if (isTodo) setMessage(null)
    try {
      if (note.kind === 'todo') await addTasks(items)
      else await writeNote(submitted, targetPath, note.kind)
      setFailures(0)
      destination.rememberUse(destination.segments)
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error'
      if (isTodo) {
        // To-dos have no status line, so theirs is a notice.
        setError(reason)
      } else {
        if (await settle(error)) {
          setSaveError(null)
          return setFailures(0)
        }
        setSaveError(reason)
      }
      setFailures(count => count + 1)
    } finally {
      setSaving(false)
    }
  }
  const settle = useNoteSaveRefusedBlock({ note, text, file, destination, setFilename, notices })
  useNoteDeletedBlock({ text, file, forgetDraft: journals.note.resolve })
  const writes = useNoteWritesBlock({ text, file, targetPath, isTodo, saveNow })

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
    })) await writes.saveRef.current()
  }

  useNoteSaveTimesBlock({ text, path: targetPath, isTodo, isDirty, canSave, failures, saveRef: writes.saveRef })

  return {
    ...writes,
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
    tasksJustSaved,
  }
}
