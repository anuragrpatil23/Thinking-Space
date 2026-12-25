// @vitest-environment jsdom
// Where a note on New Note is written, and what becomes of the file it leaves:
// moving to another folder, a name that is taken, a file changed elsewhere, a
// note emptied again. See docs/contracts/DURABILITY.md.

import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the import below then returns at once.
import '@/components/orchestrators/useNoteComposerOrch'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))

const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')

const NOTE = 'thoughts/2026-12-17.md'
const MOVED = 'work/garden/thoughts/2026-12-17.md'
const PROJECTS = JSON.stringify({
  version: 1,
  projects: [{ uuid: 'p-1', key: 'garden', name: 'Garden', group: 'work', roots: ['work/garden'], mission: '', description: '', aliases: [], color: '' }],
})

function fileText(body: string): string {
  return `---\ntitle: "A day"\nuuid: "u-1"\n---\n\n${body}`
}

async function open(files: Record<string, string> = {}) {
  vault = createMemoryVaultFsBlock({ '.thinking-space/projects.json': PROJECTS, ...files })
  // As the real vault does: a note that exists is never created again.
  vault.fs.create = async (path, data) => {
    if (vault.files.has(path)) throw new Error(`File already exists: ${path}`)
    await vault.fs.write(path, data)
  }
  const view = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(view.result.current.projectDestinations).toHaveLength(1))
  await waitFor(() => expect(view.result.current.readyForTyping).toBe(true))
  return view
}

const notes = () => [...vault.files.keys()].filter(path => !path.startsWith('.thinking-space/')).sort()

async function settle(ms = 4000) {
  for (let at = 0; at < ms; at += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500) })
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
})
// The last save ends here, not in the next test: a page that opens the same note waits for it
afterEach(async () => { cleanup(); await vi.advanceTimersByTimeAsync(5000); vi.useRealTimers() })

describe('picking another folder with a note on screen', () => {
  it('moves the note, and the file this page made goes', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('about the beans'))
    await settle()
    expect(notes()).toEqual([NOTE])
    await act(async () => { await result.current.selectProject('garden') })
    await settle()
    expect(notes()).toEqual([MOVED])
    expect(vault.files.get(MOVED)).toContain('about the beans')
    expect(result.current.targetPath).toBe(MOVED)
    expect(result.current.activeProjectKey).toBe('garden')
    expect(result.current.message).toBe(`Moved to ${MOVED}.`)
    expect(result.current.saveState).toBe('saved')

    act(() => result.current.setEditorBody('about the beans and peas'))
    await settle()
    expect(vault.files.get(MOVED)).toContain('about the beans and peas')
  })

  it('puts a file that was there before back as it was', async () => {
    const { result } = await open({ [NOTE]: fileText('from this morning\n') })
    act(() => result.current.setEditorBody('from this morning\nadded now\n'))
    await settle()
    expect(vault.files.get(NOTE)).toContain('added now')
    await act(async () => { await result.current.selectProject('garden') })
    expect(vault.files.get(NOTE)).toBe(fileText('from this morning\n'))
    expect(vault.files.get(MOVED)).toContain('from this morning\nadded now')
  })

  it('leaves a file that something else changed', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('mine'))
    await settle()
    vault.files.set(NOTE, fileText('theirs\n'))
    await act(async () => { await result.current.selectProject('garden') })
    expect(vault.files.get(NOTE)).toBe(fileText('theirs\n'))
    expect(vault.files.get(MOVED)).toContain('mine')
    expect(result.current.message).toContain('changed elsewhere')
  })

  it('takes the next free name, and never adds to the note that is there', async () => {
    const { result } = await open({ [MOVED]: fileText('the garden today\n') })
    act(() => result.current.setEditorBody('mine'))
    await act(async () => { await result.current.applyDestinationPath('work/garden/thoughts') })
    expect(vault.files.get(MOVED)).toBe(fileText('the garden today\n'))
    expect(result.current.targetPath).toMatch(/2026-12-17-2\.md$/)
    expect(vault.files.get(result.current.targetPath!)).toContain('mine')
  })

  it('goes to the very folder that was picked by hand', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('mine'))
    await act(async () => { await result.current.applyDestinationPath('archive/2024') })
    expect(result.current.targetPath).toBe('archive/2024/2026-12-17.md')
    expect(notes()).toEqual(['archive/2024/2026-12-17.md'])
  })

  it('stays where it was when the new file cannot be written', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('mine'))
    await settle()
    vault.fs.create = async () => { throw new Error('disk full') }
    await act(async () => { await result.current.selectProject('garden') })
    expect(result.current.error).toBe('disk full')
    expect(result.current.targetPath).toBe(NOTE)
    expect(result.current.editorBody).toBe('mine')
    expect(vault.files.get(NOTE)).toContain('mine')
  })

  it('opens the note of that folder when nothing is typed', async () => {
    const { result } = await open({ [MOVED]: fileText('the garden today\n') })
    await act(async () => { await result.current.selectProject('garden') })
    await waitFor(() => expect(result.current.editorBody).toBe('the garden today\n'))
    expect(notes()).toEqual([MOVED])
    await act(async () => { await result.current.selectProject(null) })
    await waitFor(() => expect(result.current.targetPath).toMatch(/2026-12-17/))
  })
})

describe('saving', () => {
  it('takes the next free name when another window took this one', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('mine'))
    vault.files.set(NOTE, fileText('theirs\n'))
    await settle()
    expect(vault.files.get(NOTE)).toBe(fileText('theirs\n'))
    expect(vault.files.get('thoughts/2026-12-17-2.md')).toContain('mine')
    expect(result.current.saveState).toBe('saved')
    // Still said after the saves that followed, until the note is left.
    act(() => result.current.setEditorBody('mine and more'))
    await settle()
    expect(vault.files.get('thoughts/2026-12-17-2.md')).toContain('mine and more')
    expect(result.current.message).toContain('already taken')
    expect(result.current.messageStays).toBe(true)
    await act(async () => { await result.current.startNewNote() })
    expect(result.current.message).toBeNull()
  })

  it('joins what is typed onto a file that something else changed', async () => {
    const { result } = await open({ [NOTE]: fileText('one\ntwo\n') })
    act(() => result.current.setEditorBody('one\ntwo\nmine\n'))
    await vault.fs.write(NOTE, fileText('zero\none\ntwo\n'))
    await settle(8000)
    expect(vault.files.get(NOTE)).toContain('zero\none\ntwo\nmine\n')
  })

  it('tries again until the vault takes it', async () => {
    const { result } = await open()
    const create = vault.fs.create
    vault.fs.create = async () => { throw new Error('not there') }
    act(() => result.current.setEditorBody('mine'))
    await settle(2000)
    expect(result.current.saveState).toBe('failed')
    expect(result.current.saveError).toBe('not there')
    expect(result.current.error).toBeNull()
    vault.fs.create = create
    await settle(8000)
    expect(vault.files.get(NOTE)).toContain('mine')
    expect(result.current.saveState).toBe('saved')
    expect(result.current.saveError).toBeNull()
  })

  it('saves on the way out', async () => {
    const view = await open()
    act(() => view.result.current.setEditorBody('half a thou'))
    view.unmount()
    await settle(500)
    expect(vault.files.get(NOTE)).toContain('half a thou')
  })

  it('adds a list of tasks once, however often it is asked', async () => {
    const { result } = await open()
    act(() => result.current.setNoteKind('todo'))
    await settle(500)
    act(() => result.current.setEditorBody('buy milk'))
    await act(async () => { await result.current.requestSave() })
    await act(async () => { await result.current.requestSave() })
    const list = vault.files.get('todos/2026-12-17.md')!
    expect(list.split('buy milk')).toHaveLength(2)
    expect(result.current.message).toBe('1 task saved to todos/2026-12-17.md.')
    expect(result.current.saveFeedbackVisible).toBe(true)
  })
})

describe('a note emptied again', () => {
  it('leaves no file, and the next word makes it anew', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('a'))
    await settle()
    expect(notes()).toEqual([NOTE])
    act(() => result.current.setEditorBody(''))
    await settle()
    expect(notes()).toEqual([])
    act(() => result.current.setEditorBody('again'))
    await settle()
    expect(vault.files.get(NOTE)).toContain('again')
  })

  it('is not tried again and again when it cannot be saved', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('a'))
    await settle()
    let tries = 0
    vault.fs.write = async (path) => { if (path === NOTE) tries += 1; throw new Error('disk full') }
    act(() => result.current.setEditorBody(''))
    await settle(10_000)
    expect(vault.files.get(NOTE)).toContain('a')
    expect(tries).toBeLessThanOrEqual(2)
  })

  it('is left alone when the file was there before', async () => {
    const { result } = await open({ [NOTE]: fileText('before\n') })
    act(() => result.current.setEditorBody(''))
    await settle()
    expect(notes()).toEqual([NOTE])
  })
})

describe('a page that opens in To Do mode', () => {
  it('reads the note when it is asked for', async () => {
    localStorage.setItem('ltm-new-note-kind', '"todo"')
    const { result } = await open({ [NOTE]: fileText('from this morning\n') })
    await settle(500)
    expect(result.current.targetPath).toBe('todos/2026-12-17.md')
    act(() => result.current.setNoteKind('thought'))
    await waitFor(() => expect(result.current.editorBody).toBe('from this morning\n'))
    expect(result.current.readyForTyping).toBe(true)
  })
})

describe('New note', () => {
  it('saves this one, and starts blank on a free name', async () => {
    const { result } = await open()
    act(() => result.current.setEditorBody('the first'))
    await act(async () => { await result.current.startNewNote() })
    await settle()
    expect(vault.files.get(NOTE)).toContain('the first')
    expect(result.current.editorBody).toBe('')
    expect(result.current.targetPath).toBe('thoughts/2026-12-17-2.md')
    expect(notes()).toEqual([NOTE])
  })

  it('clears nothing when this one cannot be saved', async () => {
    const { result } = await open()
    vault.fs.create = async () => { throw new Error('disk full') }
    act(() => result.current.setEditorBody('the first'))
    await act(async () => { await result.current.startNewNote() })
    expect(result.current.editorBody).toBe('the first')
    expect(result.current.error).toContain('nothing was cleared')
  })
})

describe('a note asked for in a folder', () => {
  it('goes there and is alone in it; the next one goes where notes usually go', async () => {
    const { result } = await open({ 'Projects/Garden/2026-12-17.md': fileText('of today') })
    act(() => result.current.setEditorBody('about the beans'))
    await settle()
    await act(async () => { await result.current.startNewNote('Projects/Garden') })
    await settle()
    expect(result.current.editorBody).toBe('')
    expect(notes()).toEqual(['Projects/Garden/2026-12-17.md', NOTE]) // nothing typed, no file
    act(() => result.current.setEditorBody('the pond'))
    await settle()
    const made = result.current.targetPath!
    expect(made).toMatch(/^Projects\/Garden\/2026-12-17.+\.md$/)
    expect(vault.files.get(made)).toContain('the pond')

    await act(async () => { await result.current.startNewNote() }) // the page's own button: beside this one
    expect(result.current.destinationPath).toBe('Projects/Garden')
    await act(async () => { await result.current.startNewNote('Projects/Pond') })
    await act(async () => { await result.current.startNewNote(null) }) // the dock's +
    await settle()
    expect(result.current.destinationPath).toBe('thoughts')
    expect(vault.files.get(NOTE)).toContain('about the beans')
  })
})

it('adds only what is new when the list on screen grows', async () => {
  const { result } = await open()
  act(() => result.current.setNoteKind('todo'))
  await settle(500)
  act(() => result.current.setEditorBody('buy milk'))
  await act(async () => { await result.current.requestSave() })
  act(() => result.current.setEditorBody(`${result.current.editorBody}\nbuy eggs`))
  await act(async () => { await result.current.requestSave() })
  const list = vault.files.get('todos/2026-12-17.md')!
  expect(list.split('buy milk')).toHaveLength(2)
  expect(list.split('buy eggs')).toHaveLength(2)
})

it('the Save button pressed twice adds a list once, and what is typed meanwhile stays', async () => {
  const { result } = await open()
  act(() => result.current.setNoteKind('todo'))
  await settle(500)
  act(() => result.current.setEditorBody('buy milk'))
  await act(async () => {
    const first = result.current.save()
    const second = result.current.save()
    result.current.setEditorBody('buy milk\nbuy eg')
    await Promise.all([first, second])
  })
  const list = vault.files.get('todos/2026-12-17.md')!
  expect(list.split('buy milk')).toHaveLength(2)
  expect(result.current.editorBody.trim()).toBe(list.includes('buy eg') ? '' : 'buy eg')
})
