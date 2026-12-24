// @vitest-environment jsdom
// Another name for the note on New Note, typed in its settings or given in the file list; and what is typed
// while the note goes elsewhere. See docs/contracts/DURABILITY.md.
import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the import below then returns at once.
import '@/components/orchestrators/useNoteComposerOrch'
import '@/services/orchestrators/fileSystemOrch'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')
const { holdOpenFileBlock, onFileMovedBlock, tellFileSavedBlock } = await import('@/services/lego_blocks/units/openFilesBlock')
const { renameVaultPathOrch, moveVaultPathOrch, trashVaultPathOrch } = await import('@/services/orchestrators/fileSystemOrch')

const NOTE = 'thoughts/2026-12-17.md'

async function open({ canRename = true, files = {} as Record<string, string> } = {}) {
  vault = createMemoryVaultFsBlock({ 'old/x.md': 'x', ...files })
  // As the real vault does: a note that exists is never created again.
  vault.fs.create = async (path, data) => {
    if (vault.files.has(path)) throw new Error(`File already exists: ${path}`)
    await vault.fs.write(path, data)
  }
  const { list } = vault.fs
  // The top folder, which the made-up vault does not list
  vault.fs.list = async folder => (folder === '' ? { files: [], folders: ['old', 'thoughts'] } : list(folder))
  if (canRename) {
    vault.fs.rename = async (from, to) => {
      const text = vault.files.get(from)!
      vault.files.delete(from)
      await vault.fs.write(to, text)
    }
  }
  const view = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(view.result.current.readyForTyping).toBe(true))
  return view
}

const notes = () => [...vault.files.keys()].filter(path => !path.startsWith('.thinking-space/') && path !== 'old/x.md').sort()
async function settle(ms = 4000) {
  for (let at = 0; at < ms; at += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500) })
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe.each([['on the Mac and the phone', true], ['in a browser, which cannot rename', false]])('a name typed in the settings, %s', (_where, canRename) => {
  it('is the name of the note on screen, with the words typed a moment ago', async () => {
    const { result } = await open({ canRename })
    act(() => result.current.setEditorBody('about the beans'))
    await settle()
    act(() => result.current.setEditorBody('about the beans and peas'))
    await act(async () => { expect(await result.current.renameNote('Beans')).toBe(true) })
    await settle()
    expect(notes()).toEqual(['thoughts/Beans.md'])
    expect(result.current.editorBody.trim()).toBe('about the beans and peas')
    expect(result.current.targetPath).toBe('thoughts/Beans.md')

    act(() => result.current.setEditorBody('about the beans, peas and corn'))
    await settle()
    expect(notes()).toEqual(['thoughts/Beans.md'])
    expect(vault.files.get('thoughts/Beans.md')).toContain('peas and corn')
    expect(result.current.saveState).toBe('saved')
  })
})

it('a name that another note has is refused, and nothing changes', async () => {
  const { result } = await open({ files: { 'thoughts/Beans.md': 'other beans' } })
  act(() => result.current.setEditorBody('mine'))
  await settle()
  await act(async () => { expect(await result.current.renameNote('Beans')).toBe(false) })
  expect(result.current.error).toContain('already exists')
  expect(result.current.targetPath).toBe(NOTE)
  expect(result.current.editorBody.trim()).toBe('mine')
  expect(vault.files.get('thoughts/Beans.md')).toBe('other beans')
})

it.each([
  ['renamed', () => renameVaultPathOrch(NOTE, 'Beans.md'), 'thoughts/Beans.md'],
  ['moved', () => moveVaultPathOrch(NOTE, 'old'), 'old/2026-12-17.md'],
])('the note is written on where it is, after it was %s in the file list', async (_how, change, to) => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  act(() => result.current.setEditorBody('about the beans and peas'))
  await act(async () => { await change() })
  expect(vault.files.get(to)).toContain('and peas')
  act(() => result.current.setEditorBody('about the beans, peas and corn'))
  await settle()
  expect(notes()).toEqual([to])
  expect(vault.files.get(to)).toContain('peas and corn')
  expect(result.current.saveState).toBe('saved')
})

it('another type leaves the note whole: no last words go to the note of that type', async () => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  act(() => result.current.setEditorBody('about the beans and peas'))
  await act(async () => { await result.current.chooseNoteKind('meeting') })
  await settle()
  expect(notes()).toEqual([NOTE])
  expect(vault.files.get(NOTE)).toContain('and peas')
  expect(result.current.editorBody).toBe('')
})

it('words typed while the note is moved to another folder stay', async () => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  const { create } = vault.fs
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  vault.fs.create = async (path, data) => { await held; return create(path, data) }
  let move: Promise<void>
  act(() => { move = result.current.applyDestinationPath('old') })
  await settle(500)
  act(() => result.current.setEditorBody('about the beans and peas'))
  await settle(2000)
  await act(async () => { release(); await move })
  await settle()
  expect(result.current.editorBody.trim()).toBe('about the beans and peas')
  expect(notes()).toEqual(['old/2026-12-17.md'])
  expect(vault.files.get('old/2026-12-17.md')).toContain('and peas')
})

it('moved to another folder it is the same file: with it go the words typed in another page that has it open', async () => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  const uuid = /uuid: (\S+)/.exec(vault.files.get(NOTE)!)![1]
  // A page beside this one, with words not saved yet, that follows its file
  let isSaved = false
  const moved = vi.fn()
  const letGo = holdOpenFileBlock(() => ({
    path: NOTE,
    saveFirst: async () => {
      if (!isSaved) vault.files.set(NOTE, `${vault.files.get(NOTE)}\nfrom the other page`)
      isSaved = true
      return true
    },
  }))
  const stop = onFileMovedBlock(moved)
  await act(async () => { await result.current.applyDestinationPath('old') })
  letGo()
  stop()
  await settle()
  expect(notes()).toEqual(['old/2026-12-17.md'])
  expect(vault.files.get('old/2026-12-17.md')).toContain('from the other page')
  expect(vault.files.get('old/2026-12-17.md')).toContain(uuid)
  expect(moved).toHaveBeenCalledWith(NOTE, 'old/2026-12-17.md', expect.anything())
  expect(result.current.editorBody).toContain('from the other page')
  expect(result.current.targetPath).toBe('old/2026-12-17.md')
})

it('shows what another page saved into the note, and the next key goes onto that', async () => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  vault.files.set(NOTE, vault.files.get(NOTE)!.replace('about the beans', 'about the beans and peas'))
  act(() => tellFileSavedBlock(NOTE))
  await settle(1000)
  expect(result.current.editorBody.trim()).toBe('about the beans and peas')
  act(() => result.current.setEditorBody(`${result.current.editorBody.trimEnd()} and corn`))
  await settle()
  expect(vault.files.get(NOTE)!.match(/about the beans/g)).toHaveLength(1)
  expect(vault.files.get(NOTE)).toContain('and peas and corn')
})

it('deleted in the file list, the Trash has every word, the page is blank, and what is typed next is a new note', async () => {
  const { result } = await open()
  let trashed = ''
  vault.fs.trash = async (path) => { trashed = vault.files.get(path)!; vault.files.delete(path); return 'trash/1' }
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  act(() => result.current.setEditorBody('about the beans and peas'))
  await act(async () => { await trashVaultPathOrch(NOTE) })
  await settle()
  expect(trashed).toContain('and peas')
  expect(notes()).toEqual([])
  expect(result.current.editorBody).toBe('')
  expect(JSON.stringify({ ...localStorage })).not.toContain('and peas')

  act(() => result.current.setEditorBody('corn'))
  await settle()
  expect(result.current.saveState).toBe('saved')
  expect(vault.files.get(NOTE)).toContain('corn')
  expect(vault.files.get(NOTE)).not.toContain('beans')
})

it('deleted by something else, it is written again whole at the next key, once', async () => {
  const { result } = await open()
  act(() => result.current.setEditorBody('about the beans'))
  await settle()
  vault.files.delete(NOTE)
  act(() => result.current.setEditorBody(`${result.current.editorBody.trimEnd()} and peas`))
  await settle(8000)
  expect(notes()).toEqual([NOTE])
  expect(vault.files.get(NOTE)!.match(/about the beans and peas/g)).toHaveLength(1)
  expect(vault.files.get(NOTE)!.match(/uuid:/g)).toHaveLength(1)
  expect(result.current.saveState).toBe('saved')
  expect(result.current.editorBody.trim()).toBe('about the beans and peas')
})
