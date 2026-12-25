// @vitest-environment jsdom
// Words typed in New Note before its file has been read are kept, however long the read takes, and so
// is the file's text. See docs/contracts/DURABILITY.md, "Saving what is typed".

import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the import below then returns at once.
import '@/components/orchestrators/useNoteComposerOrch'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))

const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')

const NOTE = 'thoughts/2026-12-17.md'
const FILE = '---\ntitle: "A day"\nuuid: "u-1"\n---\n\nWritten this morning.\n'

/** The composer on a vault whose note is still in iCloud: reading it ends when `arrive` is called. */
function openWhileReading(files: Record<string, string>) {
  vault = createMemoryVaultFsBlock(files)
  let arrive = () => {}
  const there = new Promise<void>((resolve) => { arrive = resolve })
  const { read, exists } = vault.fs
  vault.fs.read = async (path) => { if (path === NOTE) await there; return read(path) }
  vault.fs.exists = async (path) => { if (path === NOTE) await there; return exists(path) }
  const { result } = renderHook(() => useNoteComposerOrch())
  // As the editor does it: each key is typed onto what the editor shows, which may be behind the page.
  let shown = ''
  return {
    result,
    adopt: () => { shown = result.current.editorBody },
    type: (more: string) => act(() => {
      const before = shown
      shown += more
      result.current.setEditorBody(shown, before)
    }),
    arrive: async () => {
      arrive()
      await waitFor(() => expect(result.current.loadingTargetContent).toBe(false))
    },
  }
}
const pass = async (ms: number) => {
  for (let at = 0; at < ms; at += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500) })
}

describe('typing before the note has been read', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('keeps the words and the file, on screen and on disk', async () => {
    const page = openWhileReading({ [NOTE]: FILE })
    await waitFor(() => expect(page.result.current.loadingTargetContent).toBe(true))
    page.type('Typed')
    await pass(4000)
    page.type(' meanwhile')
    expect(vault.files.get(NOTE)).toBe(FILE)
    await page.arrive()
    expect(page.result.current.editorBody).toBe('Written this morning.\nTyped meanwhile')
    await pass(6000)
    expect(vault.files.get(NOTE)).toContain('Written this morning.\nTyped meanwhile')
  })

  it('shows a file that another program makes under the open, empty page, and not over words typed there', async () => {
    const page = openWhileReading({})
    await page.arrive()
    await act(async () => { await vault.fs.write(NOTE, FILE); tellFileSavedBlock(NOTE) })
    await pass(1000)
    expect(page.result.current.editorBody.trim()).toBe('Written this morning.')
    page.adopt()
    page.type('Mine')
    await pass(6000)
    expect(vault.files.get(NOTE)).toMatch(/Written this morning\.\n*Mine/)
  })

  it('keeps both when the next key comes before the editor shows the file', async () => {
    const page = openWhileReading({ [NOTE]: FILE })
    await waitFor(() => expect(page.result.current.loadingTargetContent).toBe(true))
    page.type('Wri')
    await page.arrive()
    page.type('t')
    page.type('e')
    expect(page.result.current.editorBody).toBe('Written this morning.\nWrite')
    page.adopt()
    page.type(' on')
    // The page hears of a key when typing rests.
    await waitFor(() => expect(page.result.current.editorBody).toBe('Written this morning.\nWrite on'))
  })

  it('keeps the words when there is no file yet', async () => {
    const page = openWhileReading({})
    await waitFor(() => expect(page.result.current.loadingTargetContent).toBe(true))
    page.type('First words')
    await page.arrive()
    await pass(6000)
    expect(page.result.current.editorBody).toBe('First words')
    expect(vault.files.get(NOTE)).toContain('First words')
  })
})
