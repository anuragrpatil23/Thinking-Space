// How the text on New Note gets into its file, and what is known of that. When it is
// saved by itself is `useNoteSaveTimesBlock`. See docs/contracts/DURABILITY.md.
//
// To-dos are never saved by themselves: `todos.create` appends, so a second try
// would add every task again.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useNoteSaveTimesBlock } from '@/components/lego_blocks/hooks/shared/useNoteSaveTimesBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import type { CapabilityActor } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { unsavedPartOfDraftBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import {
  bufferHasUnsavedTextBlock,
  noteEditorBodyBlock,
  rebaseBufferOntoWriteBlock,
  shouldRequestSaveBlock,
  splitTodoItemsBlock,
  type NoteKindBlock,
  type NoteSaveStateBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'
import { invokeCapabilityOrThrow } from '@/services/orchestrators/capabilityRouterOrch'
import { ThoughtConflictError } from '@/services/orchestrators/thoughtsOrch'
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

const OTHER_TEXT_KEPT = 'This note was changed elsewhere in the same place. That text is kept as a draft, offered when you open the note again.'

/** Both changed the same place, and what is typed won: the next save writes over the other text. It is kept and
 *  offered, since a revision of it is gone after a few pauses in typing. False: `next` has all of it. */
function keepWhatIsWrittenOverBlock(path: string, onDisk: string, next: string): boolean {
  if (unsavedPartOfDraftBlock(onDisk, next) === null) return false
  keepTextAsDraftBlock(onDisk, path)
  return true
}

function saveStateOf({ saving, isDirty, hasFailed, isInFile }: Record<'saving' | 'isDirty' | 'hasFailed' | 'isInFile', boolean>): NoteSaveStateBlock {
  if (saving) return 'saving'
  if (isDirty) return hasFailed ? 'failed' : 'dirty'
  return isInFile ? 'saved' : 'idle'
}

/** Runs what writes the note one after the other. Two saves at once made a new note twice, and a save during a
 *  move wrote to the file it was moved from. */
function useOneAtATime() {
  const running = useRef<Promise<unknown> | null>(null)
  return useCallback(async <T,>(work: () => Promise<T>): Promise<T> => {
    while (running.current) await running.current.catch(() => undefined)
    const run = work()
    running.current = run
    try { return await run } finally { running.current = null }
  }, [])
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
  const { setError, setMessage, setStayingMessage } = notices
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
    // No message: the title bar says "Saved", and a banner would push the page down at every pause.
  }

  /** The name was taken while this note was unwritten: by another window, another
   *  device or by hand. Creating it can never succeed. The two are different notes,
   *  so this one takes the next free name, and auto-save writes it there. */
  const takeNextName = async (error: unknown): Promise<boolean> => {
    if (file.knownRef.current?.version || !(error instanceof Error) || !error.message.startsWith('File already exists')) return false
    const taken = note.filename
    const free = await findFreeNoteFilenameBlock(destination.path, taken).catch(() => null)
    if (!free || free === taken) return false
    setFilename(free)
    setSaveError(null)
    setFailures(0)
    setStayingMessage(`${taken} was already taken, so this note is ${free}.`)
    return true
  }

  const saveNow = async () => {
    // Moved or renamed a moment ago: this render still has the old place. The page saves again once it is drawn.
    if (!isTodo && file.knownRef.current?.path !== targetPath) return
    // The text as it is now: the page is told it only when typing rests.
    const submitted = text.textNow()
    const items = isTodo ? splitTodoItemsBlock(noteEditorBodyBlock(submitted, parseNoteCanvasBlock)) : []
    if (!targetPath || (isTodo ? items.length === 0 : file.loading || !submitted.trim())) return

    setSaving(true)
    // A retry is nobody's action, so it leaves the notice on screen.
    if (failures === 0) setError(null)
    // A note saves by itself, so its save takes no message away. To-dos are sent by a person.
    if (isTodo) setMessage(null)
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
          const next = rebaseBufferOntoWriteBlock({
            submitted: savedRef.current, onDisk: onDisk.content, current: contentRef.current,
          })
          if (keepWhatIsWrittenOverBlock(targetPath, onDisk.content, next)) setStayingMessage(OTHER_TEXT_KEPT)
          file.hold(targetPath, onDisk, next)
        }
        setSaveError(reason)
      }
      setFailures(count => count + 1)
    } finally {
      setSaving(false)
    }
  }
  const saveNowRef = useRef(saveNow)
  saveNowRef.current = saveNow
  const alone = useOneAtATime()
  const isUnsaved = useCallback(() => bufferHasUnsavedTextBlock(contentRef.current, savedRef.current), [contentRef, savedRef])
  const save = async () => {
    if (isTodo) return saveNow()
    await alone(async () => { if (contentRef.current !== savedRef.current) await saveNowRef.current() })
  }
  const saveRef = useRef(save)
  saveRef.current = save

  /** Before the note goes elsewhere. False: some of what was typed is not in its file. */
  const saveFirst = useCallback(async (): Promise<boolean> => {
    if (isUnsaved()) await saveRef.current()
    return !isUnsaved()
  }, [isUnsaved])
  useOpenFileToSaveBlock(!isTodo && file.known?.version ? file.known.path : null, saveFirst)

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

  useNoteSaveTimesBlock({ text, isTodo, isDirty, canSave, failures, saveRef })

  return {
    save,
    /** The save of the latest render, for what runs later than its own. */
    saveRef,
    saveFirst,
    alone,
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
