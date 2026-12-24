// New Note without its looks: which note it is, where it goes, what is typed, and
// what the page can ask for. The page (`NewNoteOrch`) decides how it looks; what
// has no bearing on the saved note (which panel is open) is state of its own.
//
// Each job is its own hook, in the order they run:
//   useNoteDestinationBlock   the folder, and the folders offered
//   useNoteTextBlock          the text, and what the page knows of it
//   useNoteFileBlock          the file behind it: reading it, its version
//   useNoteJournalsBlock      the second copy of what is typed
//   useNoteSavingBlock        when and how it is saved
//   useNoteHuskCleanupBlock   no empty file left behind
//   useNoteDraftRestoreBlock  putting an unsaved draft back
// The order counts: the journal must see the text the file hook swapped in, and
// on the way out the save comes before the cleanup. See docs/contracts/DURABILITY.md.

import { useCallback, useMemo, useRef, useState } from 'react'

import { useNoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import { useNoteDraftRecoveryBlock, type DraftsBesideFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRecoveryBlock'
import { useNoteDraftRestoreBlock, type RestoredNoteBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRestoreBlock'
import { useNoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import { useNoteHuskCleanupBlock } from '@/components/lego_blocks/hooks/shared/useNoteHuskCleanupBlock'
import { useNoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import { useNoteSavingBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import { useNoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import {
  NOTE_KIND_PREF_KEY_BLOCK,
  bufferHasUnsavedTextBlock,
  buildFrontmatterPreviewBlock,
  buildTargetPathBlock,
  computeNoteContentMetaBlock,
  ensureMarkdownFilenameBlock,
  normalizePickableNoteKindBlock,
  noteKindFolderBlock,
  noteTitleFromFilenameBlock,
  readJsonStorageBlock,
  todayDateStrBlock,
  todayFilenameBlock,
  writeJsonStorageBlock,
  type NoteContentMetaBlock,
  type NoteKindBlock,
  type NoteSaveStateBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'
import { normalizeSegmentsBlock, type ProjectDestinationBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'
import type { NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { tasksWithDraftBlock } from '@/services/lego_blocks/units/noteDraftRestoreBlock'
import { moveNoteOrch } from '@/services/orchestrators/moveNoteOrch'

export interface NoteComposerOrch {
  // --- destination ---
  /** The user's projects that can hold notes, as destination bases. */
  projectDestinations: ProjectDestinationBlock[]
  /** Key of the project the current destination sits under, or null at the
   *  vault root / outside every project. */
  activeProjectKey: string | null
  mostUsedDestinations: Array<{ path: string; count: number }>
  /** Recently used destination folders, newest first — written on save. */
  recentDestinations: string[]
  /** Folders picked by hand in Explorer, newest first. */
  browsedDestinations: string[]
  destinationPath: string

  // --- identity ---
  filename: string
  targetPath: string | null

  // --- mode + settings ---
  noteKind: NoteKindBlock
  /** `noteKind === 'todo'` — kept because the todo save path branches on it. */
  makeThisTodo: boolean
  todoDateStr: string
  emotions: string[]
  /** Freeform tags the user typed. Emotions end up in the same `tags` field on
   *  disk under an `emotion/` namespace — these are the un-namespaced ones. */
  tags: string[]

  // --- content ---
  /** Markdown body with the canvas fence stripped — what the editor shows. */
  editorBody: string
  contentMeta: NoteContentMetaBlock
  frontmatterPreview: string
  todoItemCount: number

  // --- status ---
  saving: boolean
  loadingTargetContent: boolean
  /** Its file has been read. Before that, the file's text would land over what is typed. */
  readyForTyping: boolean
  error: string | null
  message: string | null
  canSave: boolean
  saveFeedbackVisible: boolean
  /** Drives the ambient editing badge in place of a Save button. */
  saveState: NoteSaveStateBlock
  /** Epoch ms of the last successful note write, for the status hover. */
  lastSavedAt: number | null
  /** Why the last note save failed, for the status hover. */
  saveError: string | null

  // --- actions ---
  setFilename: (value: string) => void
  setEmotions: (value: string[]) => void
  setTags: (value: string[]) => void
  setTodoDateStr: (value: string) => void
  setNoteKind: (kind: NoteKindBlock) => void
  /** Goes up when something other than typing changed the text: the editor's `valueTurn`. */
  contentTurn: number
  setEditorBody: (nextBody: string, before?: string | (() => string)) => void
  setMessage: (value: string | null) => void
  applyDestinationPath: (path: string) => Promise<void>
  /** Move the destination to a project's folder, keeping the note-type suffix.
   *  `null` means the vault root. */
  selectProject: (projectKey: string | null) => Promise<void>
  /** Record the current destination as an Explorer pick. Called when the browser
   *  closes, not on every click inside it. */
  rememberBrowsedDestination: () => void
  /** Start a blank note in the *current* folder, on a filename nothing occupies. */
  startNewNote: () => Promise<void>
  /** False while `startNewNote` is looking for a free filename. */
  startingNewNote: boolean
  save: () => Promise<void>
  /** Explicit save (Cmd+S / Ctrl+S). Silent no-op when there is nothing to
   *  write; guarded against duplicating an appended todo list. */
  requestSave: () => Promise<void>

  /** Text from an earlier session that never reached a file. Empty in the
   *  normal case; non-empty means something crashed. */
  recoverableDrafts: NoteDraftEntryBlock[]; draftsBesideFile: DraftsBesideFileBlock
  /** Load a recovered draft into the composer, at its original destination. */
  recoverDraft: (entry: NoteDraftEntryBlock) => void
  /** Throw a recovered draft away. Only ever a person's explicit choice. */
  discardDraft: (id: string) => Promise<void>
}

export function useNoteComposerOrch(): NoteComposerOrch {
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  // --- which note ---
  const [noteKind, setNoteKindState] = useState<NoteKindBlock>(
    () => normalizePickableNoteKindBlock(readJsonStorageBlock<NoteKindBlock>(NOTE_KIND_PREF_KEY_BLOCK, 'thought')),
  )
  const isTodo = noteKind === 'todo'
  const destination = useNoteDestinationBlock(noteKindFolderBlock(noteKind))
  const [filename, setFilename] = useState(todayFilenameBlock)
  const [todoDateStr, setTodoDateStr] = useState(todayDateStrBlock)
  const [emotions, setEmotions] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const normalizedFilename = ensureMarkdownFilenameBlock(filename)
  const todoDate = todoDateStr.trim()
  const leaf = isTodo ? (todoDate && `${todoDate}.md`) : (filename.trim() && normalizedFilename)
  const targetPath = buildTargetPathBlock(destination.path, leaf)

  // --- its text, its file, its saving ---
  const savedRef = useRef('')
  const text = useNoteTextBlock({ savedRef, everyKey: isTodo })
  const { content, contentRef, editorBody, putContent, showContent } = text
  const file = useNoteFileBlock({ text, targetPath, isTodo, onError: setError })
  const journals = useNoteJournalsBlock({ text, file, targetPath, isTodo })
  const recovery = useNoteDraftRecoveryBlock({ own: [journals.note.draftId, journals.tasks.draftId] })
  const saving = useNoteSavingBlock({
    note: { kind: noteKind, targetPath, filename: normalizedFilename, todoDate: todoDateStr, emotions, tags },
    text,
    file,
    journals,
    destination,
    setFilename,
    setError,
    setMessage,
  })
  useNoteHuskCleanupBlock({ text, file, saving, targetPath, isTodo, forgetDraft: journals.note.resolve })

  // --- where it goes ---

  /** Another folder, with no questions asked. */
  const setBase = (base: string[], byHand: boolean) => {
    destination.setBase(base, byHand)
    setError(null)
    setMessage(null)
  }

  const [moving, setMoving] = useState(false)
  const moveNote = async (base: string[], byHand: boolean, kind: Exclude<NoteKindBlock, 'todo'>) => {
    if (moving) return
    setMoving(true)
    setError(null)
    setMessage(null)
    try {
      const folder = byHand ? base : destination.under(base)
      const moved = await moveNoteOrch({
        content: contentRef.current,
        folder: folder.join('/'),
        filename: normalizedFilename,
        kind,
        emotions,
        tags,
        origin: {
          path: targetPath,
          lastWritten: savedRef.current,
          sessionStart: file.foundRef.current,
          createdHere: file.createdHereRef.current,
        },
      })
      setBase(base, byHand)
      setFilename(moved.filename)
      file.arrive(moved.path, moved.file, moved.file.content, true)
      saving.forgetFailures()
      journals.note.resolve()
      destination.rememberUse(folder)
      setMessage(`Moved to ${moved.path}.${moved.originNote}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move the note')
    } finally {
      setMoving(false)
    }
  }

  /** With text on screen, another folder moves this note; without, it opens the
   *  note of that folder. It never asks: starting a new one is New note's job. */
  const goTo = async (base: string[], byHand: boolean) => {
    if (!(await journals.keepNow())) {
      setError(
        'Could not put this note anywhere safe yet, so nothing was moved or cleared. '
        + 'Your text is still here — check that the vault is reachable.',
      )
      return
    }
    const hasText = contentRef.current.trim().length > 0
    // Tasks are added to a list, so there is no file of theirs to move.
    if (!hasText || noteKind === 'todo' || base.join('/') === destination.base.join('/')) setBase(base, byHand)
    else await moveNote(base, byHand, noteKind)
  }

  const applyDestinationPath = async (path: string) => {
    const base = normalizeSegmentsBlock(path)
    if (base.length > 0) await goTo(base, true)
  }

  const selectProject = (projectKey: string | null) => (
    goTo(destination.projects.find(({ key }) => key === projectKey)?.segments ?? [], false)
  )

  const { setKindFolder } = destination
  const setNoteKind = useCallback((kind: NoteKindBlock) => {
    setNoteKindState(kind)
    writeJsonStorageBlock(NOTE_KIND_PREF_KEY_BLOCK, kind)
    const folder = noteKindFolderBlock(kind)
    if (folder) setKindFolder([folder])
  }, [setKindFolder])

  // --- a new one ---

  /** A blank note in the same folder. The composer opens the note a path already
   *  has, one a day per folder, so this looks for a name nothing has. */
  const [startingNewNote, setStartingNewNote] = useState(false)
  const startNewNote = async () => {
    if (!destination.path) {
      setError('Pick a destination folder first.')
      return
    }
    if (bufferHasUnsavedTextBlock(contentRef.current, savedRef.current)) {
      await saving.saveRef.current()
      if (contentRef.current !== savedRef.current) {
        // The save has given its reason. This says what was not done.
        setMessage(null)
        setError(current => current
          ? `${current} — the current note was left open and nothing was cleared.`
          : 'Could not save the current note, so it was left open and nothing was cleared.')
        return
      }
    }
    setStartingNewNote(true)
    try {
      const free = await findFreeNoteFilenameBlock(destination.path, todayFilenameBlock())
      if (!free) {
        setError(`Could not find a free file name in ${destination.path}.`)
        return
      }
      // Cleared before the path changes: text on screen is carried along to another file.
      putContent('')
      savedRef.current = ''
      setEmotions([])
      setTags([])
      setFilename(free)
      setError(null)
      // No message: the title bar and the blank page say it.
      setMessage(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start a new note')
    } finally {
      setStartingNewNote(false)
    }
  }

  // --- an unsaved draft, put back ---

  // The hook has saved what was on screen and joined the draft with its file.
  const adoptNote = (entry: NoteDraftEntryBlock, note: RestoredNoteBlock) => {
    const segments = normalizeSegmentsBlock(note.targetPath)
    setFilename(segments.pop() ?? filename)
    setBase(segments, true)
    file.arrive(note.targetPath, note.onDisk, note.content)
    journals.note.adopt(entry.id)
    recovery.forgetDraft(entry.id)
    if (note.content === savedRef.current) {
      journals.note.resolve()
    } else {
      journals.note.record({ ...note, createdTarget: file.createdHereRef.current })
      journals.note.flushHotSync()
    }
    setMessage(note.message)
  }

  const adoptTasks = (entry: NoteDraftEntryBlock) => {
    const list = tasksWithDraftBlock(content === journals.addedTasksRef.current ? '' : content, entry)
    if (list.target) {
      setBase(normalizeSegmentsBlock(list.target.folder), true)
      setTodoDateStr(list.target.day)
    }
    putContent(list.content)
    journals.tasks.adopt(entry.id)
    recovery.forgetDraft(entry.id)
    setError(null)
    setMessage('Recovered tasks that were not added yet.')
  }

  const restoreDraft = useNoteDraftRestoreBlock({
    content,
    contentRef,
    baseRef: savedRef,
    busy: saving.saving || file.awaited || moving || startingNewNote,
    canSave: saving.canSave,
    saveFailed: saving.hasFailed,
    folder: destination.path,
    makeThisTodo: isTodo,
    switchTo: setNoteKind,
    save: saving.save,
    adopt: adoptNote,
    adoptTasks,
    onStopped: setError,
    onDrawing: setMessage,
  })

  // --- what is shown of it ---
  // From what the person wrote, not from the file: its frontmatter has words and lines too.
  const contentMeta = useMemo(() => computeNoteContentMetaBlock(editorBody), [editorBody])
  const frontmatterPreview = useMemo(
    () => buildFrontmatterPreviewBlock({ title: noteTitleFromFilenameBlock(normalizedFilename), emotions, tags }),
    [emotions, tags, normalizedFilename],
  )

  return {
    projectDestinations: destination.projects,
    activeProjectKey: destination.activeProjectKey,
    mostUsedDestinations: destination.mostUsed,
    recentDestinations: destination.recent,
    browsedDestinations: destination.browsed,
    destinationPath: destination.path,

    filename,
    targetPath,
    noteKind,
    makeThisTodo: isTodo,
    todoDateStr,
    emotions,
    tags,

    editorBody,
    contentTurn: text.contentTurn,
    contentMeta,
    frontmatterPreview,
    todoItemCount: saving.todoItemCount,

    saving: saving.saving,
    loadingTargetContent: file.loading,
    readyForTyping: file.isRead,
    error,
    message,
    canSave: saving.canSave,
    saveFeedbackVisible: saving.tasksJustSaved,
    saveState: saving.state,
    lastSavedAt: saving.lastSavedAt,
    saveError: saving.saveError,

    setFilename,
    setEmotions,
    setTags,
    setTodoDateStr,
    setNoteKind,
    setEditorBody: text.setEditorBody,
    setMessage,
    applyDestinationPath,
    selectProject,
    rememberBrowsedDestination: destination.rememberBrowsed,
    startNewNote,
    startingNewNote,
    save: saving.save,
    requestSave: saving.requestSave,

    recoverableDrafts: recovery.recoverableDrafts,
    draftsBesideFile: recovery.besideFile,
    recoverDraft: (entry) => { showContent(); restoreDraft(entry) },
    discardDraft: recovery.discardDraft,
  }
}
