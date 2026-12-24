// @vitest-environment jsdom
// Restoring an unsaved note must not cost any other text: not what is in the
// editor, not what the note's file holds. See docs/contracts/DURABILITY.md.

import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/components/orchestrators/useNoteComposerOrch'
import 'fake-indexeddb/auto'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import {
  DRAFT_JOURNAL_HOT_KEY_BLOCK,
  draftFilePathBlock,
  serializeNoteDraftBlock,
  type NoteDraftEntryBlock,
} from '@/services/lego_blocks/units/noteDraftJournalBlock'

let vault = createMemoryVaultFsBlock()

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))

const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')

const TODAY = '2026-12-17'
const OLD_NOTE = 'thoughts/2026-12-10.md'

function fileText(body: string): string {
  return `---\ntitle: "A day"\nuuid: "u-1"\n---\n${body}`
}

function draft(over: Partial<NoteDraftEntryBlock> = {}): NoteDraftEntryBlock {
  return {
    id: 'old-session',
    targetPath: OLD_NOTE,
    content: 'the recovered words',
    updatedAt: '2026-12-10T10:00:00.000Z',
    createdTarget: false,
    ...over,
  }
}

/** The composer, opened on a vault that holds `files` and one or more drafts. */
async function openComposer(files: Record<string, string>, drafts: NoteDraftEntryBlock[]) {
  vault = createMemoryVaultFsBlock(files)
  // As the real vault does: a note that exists is never created again.
  vault.fs.create = async (path, data) => {
    if (vault.files.has(path)) throw new Error(`File already exists: ${path}`)
    await vault.fs.write(path, data)
  }
  for (const entry of drafts) await vault.fs.write(draftFilePathBlock(entry.id), serializeNoteDraftBlock(entry))
  const view = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(view.result.current.recoverableDrafts).toHaveLength(drafts.length))
  await waitFor(() => expect(view.result.current.loadingTargetContent).toBe(false))
  return view
}

const notes = () => [...vault.files].filter(([path]) => !path.startsWith('.thinking-space/'))
const onDisk = () => notes().map(([, text]) => text).join('\n')
const times = (text: string, part: string) => text.split(part).length - 1

/** Long enough for Restore's steps, and for the auto-save after them, to land. */
async function settle() {
  for (let step = 0; step < 12; step += 1) {
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  }
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(`${TODAY}T12:00:00`) })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Restore with something already typed', () => {
  it('keeps both texts', async () => {
    const { result } = await openComposer({}, [draft()])
    act(() => result.current.setEditorBody('typed just now'))
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toContain('the recovered words')
    expect(vault.files.get(`thoughts/${TODAY}.md`)).toContain('typed just now')
    expect(vault.files.get(OLD_NOTE)).toContain('the recovered words')
    expect(vault.files.get(OLD_NOTE)).not.toContain('typed just now')
  })

  it('keeps both when they are for the same note', async () => {
    const path = `thoughts/${TODAY}.md`
    const { result } = await openComposer(
      { [path]: fileText('first line\n') },
      [draft({ targetPath: path, content: fileText('first line\nlost in the crash\n') })],
    )
    act(() => result.current.setEditorBody('first line\ntyped just now\n'))
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    const text = vault.files.get(path)!
    expect(text).toContain('typed just now')
    expect(text).toContain('lost in the crash')
    expect(times(text, 'first line')).toBe(1)
    expect(notes()).toHaveLength(1)
  })

  it('changes nothing when what is typed cannot be saved', async () => {
    const { result } = await openComposer({}, [draft()])
    const write = vault.fs.write
    vault.fs.write = async (path, data) => {
      if (path.startsWith('thoughts/')) throw new Error('disk full')
      return write(path, data)
    }
    act(() => result.current.setEditorBody('typed just now'))
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toBe('typed just now')
    expect(result.current.recoverableDrafts).toHaveLength(1)
    expect(result.current.error).toMatch(/not restored/i)
  })

  it('leaves the tasks of To Do mode where they were', async () => {
    const { result } = await openComposer({}, [draft()])
    act(() => result.current.setNoteKind('todo'))
    await settle()
    act(() => result.current.setEditorBody('buy milk'))
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toContain('the recovered words')
    expect(vault.files.get(OLD_NOTE)).toContain('the recovered words')
    act(() => result.current.setNoteKind('todo'))
    await settle()
    expect(result.current.editorBody).toBe('buy milk')
    expect(onDisk()).not.toContain('buy milk')
  })
})

describe('Restore when the note has text on disk', () => {
  it('never replaces that text', async () => {
    const { result } = await openComposer(
      { [OLD_NOTE]: fileText('written elsewhere since\n') },
      [draft()],
    )
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    const text = vault.files.get(OLD_NOTE)!
    expect(text).toContain('written elsewhere since')
    expect(text).toContain('the recovered words')
    expect(text).toContain('uuid: "u-1"')
    expect(notes()).toHaveLength(1)
  })

  it('gives a draft that belongs to no file its own note', async () => {
    const open = `thoughts/${TODAY}.md`
    const { result } = await openComposer({ [open]: fileText('written this morning\n') }, [draft({ targetPath: null })])
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(vault.files.get(open)).toBe(fileText('written this morning\n'))
    expect(vault.files.get(`thoughts/${TODAY}-2.md`)).toContain('the recovered words')
    expect(result.current.editorBody).toContain('the recovered words')
    expect(notes()).toHaveLength(2)
  })

  it('goes on with the note when the draft is its next version', async () => {
    const { result } = await openComposer(
      { [OLD_NOTE]: fileText('one\n') },
      [draft({ content: fileText('one\ntwo\n') })],
    )
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toBe('one\ntwo\n')
    expect(times(vault.files.get(OLD_NOTE)!, 'one')).toBe(1)
    expect(notes()).toHaveLength(1)
  })

  it('changes nothing when the file cannot be read', async () => {
    const { result } = await openComposer({ [OLD_NOTE]: fileText('on disk\n') }, [draft()])
    const read = vault.fs.read
    vault.fs.read = async (path) => {
      if (path === OLD_NOTE) throw new Error('not downloaded')
      return read(path)
    }
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toBe('')
    expect(result.current.recoverableDrafts).toHaveLength(1)
    expect(vault.files.get(OLD_NOTE)).toBe(fileText('on disk\n'))
  })

  it('gives the draft its own note when both hold a different drawing', async () => {
    const drawing = (id: string) => `\`\`\`thinkspace-canvas v1\n{"elements":[{"id":"${id}"}]}\n\`\`\`\n`
    const { result } = await openComposer(
      { [OLD_NOTE]: fileText(`on disk\n\n${drawing('a')}`) },
      [draft({ content: fileText(`recovered\n\n${drawing('b')}`) })],
    )
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(vault.files.get(OLD_NOTE)).toBe(fileText(`on disk\n\n${drawing('a')}`))
    expect(vault.files.get('thoughts/2026-12-10-2.md')).toContain('"id":"b"')
  })
})

describe('the draft itself', () => {
  it('is forgotten only when its text is in a note', async () => {
    const { result } = await openComposer({ [OLD_NOTE]: fileText('elsewhere\n') }, [draft()])
    const id = result.current.recoverableDrafts[0].id
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    expect(result.current.recoverableDrafts).toHaveLength(0)
    expect(vault.files.has(draftFilePathBlock(id))).toBe(true)
    await settle()
    expect(vault.files.has(draftFilePathBlock(id))).toBe(false)
    expect(localStorage.getItem(DRAFT_JOURNAL_HOT_KEY_BLOCK)).toBeNull()
  })

  it('of a drawing is never put in a note', async () => {
    const { result } = await openComposer(
      { 'sketch.excalidraw.md': 'a drawing' },
      [draft({ kind: 'excalidraw-delta', targetPath: 'sketch.excalidraw.md', content: '{"added":[]}' })],
    )
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toBe('')
    expect(result.current.recoverableDrafts).toHaveLength(1)
    expect(result.current.message).toContain('sketch.excalidraw.md')
    expect(vault.files.get('sketch.excalidraw.md')).toBe('a drawing')
  })
})

describe('switching between a note and To Do mode', () => {
  const draftTexts = () => [...vault.files]
    .filter(([path]) => path.startsWith('.thinking-space/drafts/'))
    .map(([, text]) => text)

  it('keeps tasks that were not added yet after leaving the page', async () => {
    const view = await openComposer({}, [])
    act(() => view.result.current.setNoteKind('todo'))
    await settle()
    act(() => view.result.current.setEditorBody('buy milk\ncall Sam'))
    act(() => view.result.current.setNoteKind('thought'))
    await settle()
    act(() => view.result.current.setEditorBody('a note'))
    await settle()
    view.unmount()
    await settle()
    expect(onDisk()).toContain('a note')
    expect(draftTexts().filter(text => text.includes('buy milk\ncall Sam'))).toHaveLength(1)

    const again = renderHook(() => useNoteComposerOrch())
    await waitFor(() => expect(again.result.current.recoverableDrafts).toHaveLength(1))
    act(() => again.result.current.setEditorBody('another note'))
    act(() => again.result.current.recoverDraft(again.result.current.recoverableDrafts[0]))
    await settle()
    // Tasks come back as tasks, and the note is still there behind them.
    expect(again.result.current.noteKind).toBe('todo')
    expect(again.result.current.editorBody).toBe('buy milk\ncall Sam')
    act(() => again.result.current.setNoteKind('thought'))
    await settle()
    expect(again.result.current.editorBody).toContain('another note')
  })

  it('keeps a note that was not saved yet while tasks are typed', async () => {
    const view = await openComposer({}, [])
    act(() => view.result.current.setEditorBody('half a thought'))
    act(() => view.result.current.setNoteKind('todo'))
    await act(async () => { await vi.advanceTimersByTimeAsync(50) })
    act(() => view.result.current.setEditorBody('buy milk'))
    await settle()
    view.unmount()
    await settle()
    const all = [onDisk(), ...draftTexts()].join('\n')
    expect(all).toContain('half a thought')
    expect(all).toContain('buy milk')
    expect(draftTexts().filter(text => text.includes('half a thought') && text.includes('/todos'))).toHaveLength(0)
  })

  it('adds recovered tasks to the ones on screen', async () => {
    const { result } = await openComposer({}, [draft({ kind: 'tasks', targetPath: 'todos/2026-12-10.md', content: 'old task' })])
    act(() => result.current.setNoteKind('todo'))
    await settle()
    act(() => result.current.setEditorBody('new task'))
    act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
    await settle()
    expect(result.current.editorBody).toBe('new task\nold task')
  })

  it('does not offer tasks that were added', async () => {
    const view = await openComposer({}, [])
    act(() => view.result.current.setNoteKind('todo'))
    await settle()
    act(() => view.result.current.setEditorBody('buy milk'))
    await act(async () => { await view.result.current.save() })
    act(() => view.result.current.setNoteKind('thought'))
    await settle()
    act(() => view.result.current.setNoteKind('todo'))
    await settle()
    view.unmount()
    await settle()
    expect(onDisk()).toContain('buy milk')
    expect(draftTexts()).toHaveLength(0)
  })
})

describe('The same place changed here and on another device', () => {
  it('what is typed is saved, and the other text is a draft that is offered', async () => {
    const { result } = await openComposer({}, [])
    act(() => result.current.setEditorBody('Buy milk'))
    await settle()
    const path = `thoughts/${TODAY}.md`
    const mine = vault.files.get(path)!
    expect(mine).toContain('Buy milk')
    await vault.fs.write(path, mine.replace('Buy milk', 'Buy bread for Sunday'))
    act(() => result.current.setEditorBody('Buy apples'))
    await settle()
    expect(vault.files.get(path)).toContain('Buy apples')
    const drafts = [...vault.files].filter(([file]) => file.startsWith('.thinking-space/drafts/')).map(([, text]) => text)
    expect(drafts.filter(text => text.includes('Buy bread for Sunday') && text.includes(path))).toHaveLength(1)
  })
})

it('a whole note, restored where its file is gone, keeps its own header and gets no second', async () => {
  const whole = '---\ntitle: "Garden plan"\nplanted: 2026-03-01\ntags: [garden]\n---\nBeans by the south wall.\n'
  const { result } = await openComposer({}, [draft({ content: whole })])
  act(() => result.current.recoverDraft(result.current.recoverableDrafts[0]))
  await settle()
  const text = vault.files.get(OLD_NOTE)!
  expect(text.match(/^---$/gm)).toHaveLength(2)
  expect(text.startsWith('---\ntitle: "Garden plan"\nplanted: 2026-03-01\ntags: [garden]\n')).toBe(true)
  expect(text).toContain('\nuuid: ')
  expect(text.endsWith('---\nBeans by the south wall.\n')).toBe(true)
})
