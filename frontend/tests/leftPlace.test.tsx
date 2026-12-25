// @vitest-environment jsdom
// The note that was open when iOS ended the app is there again, for a sitting; a crash starts on Home.
import 'fake-indexeddb/auto'
import '@/components/orchestrators/useNoteComposerOrch'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LEFT_PLACE_LASTS_MS_BLOCK, comeBackBlock, leavePlaceBlock, noteToOpenBlock, sayOpenNoteBlock, stayedBlock } from '@/services/lego_blocks/units/leftPlaceBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
  isCapacitorNative: () => true,
}))
const { useLeftPlaceBlock } = await import('@/components/lego_blocks/hooks/shared/useLeftPlaceBlock')
/** Every look for unwritten words that a start began: a busy computer takes longer for one than any fixed wait. */
const looks: Promise<unknown>[] = []
vi.mock('@/services/lego_blocks/integrations/unwrittenDraftBlock', async (original) => {
  const { unwrittenDraftBlock } = await original<typeof import('@/services/lego_blocks/integrations/unwrittenDraftBlock')>()
  return { unwrittenDraftBlock: () => { const look = unwrittenDraftBlock(); looks.push(look); return look } }
})
const { unwrittenDraftBlock } = await import('@/services/lego_blocks/integrations/unwrittenDraftBlock')
const { writeHotDraftBlock } = await import('@/services/lego_blocks/integrations/noteDraftJournalStoreBlock')
const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')

beforeEach(() => { localStorage.clear(); sayOpenNoteBlock(null) })
afterEach(async () => { cleanup(); await Promise.all(looks.splice(0)) })

it('goes back to a note within a sitting, once, and not after it', () => {
  leavePlaceBlock('/thinking-space?file=a.md', 1000)
  expect(comeBackBlock(1000 + LEFT_PLACE_LASTS_MS_BLOCK - 1)).toBe('/thinking-space?file=a.md')
  expect(comeBackBlock(2000)).toBeNull()
  leavePlaceBlock('/new-thought', 1000)
  expect(comeBackBlock(1000 + LEFT_PLACE_LASTS_MS_BLOCK)).toBeNull()
})

it('any other page starts on Home, and so does an app that was in front when it ended', () => {
  leavePlaceBlock('/settings', 1000)
  expect(comeBackBlock(1001)).toBeNull()
  leavePlaceBlock('/new-thought', 1000)
  stayedBlock()
  expect(comeBackBlock(1001)).toBeNull()
})

it('leaving the app is remembered, coming back ends that, and a page loaded again was not left', () => {
  const show = (state: string) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
    document.dispatchEvent(new Event('visibilitychange'))
  }
  const navigate = vi.fn()
  const start = () => renderHook(() => useLeftPlaceBlock({ currentRoute: '/new-thought', goBackTo: navigate, needsVaultSetup: false }))
  start()
  show('hidden')
  expect(comeBackBlock()).toBe('/new-thought')
  show('hidden')
  show('visible')
  expect(comeBackBlock()).toBeNull()
  window.dispatchEvent(new Event('pagehide'))
  show('hidden')
  expect(comeBackBlock()).toBeNull()
  show('visible')
})

it.each([
  ['a thought', 'thoughts/2026-12-24-2.md'],
  ['a folder picked by hand', 'work/deep/Plan.md'],
])('New Note opens on the note that was left: %s', async (_name, path) => {
  vault = createMemoryVaultFsBlock({ [path]: 'Half a thought\n' })
  sayOpenNoteBlock(path)
  leavePlaceBlock('/new-thought')
  comeBackBlock()
  const { result } = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(result.current.editorBody).toContain('Half a thought'))
  expect(result.current.targetPath).toBe(path)
  expect(noteToOpenBlock()).toBeNull()
})

const DRAFT = { id: 'd1', targetPath: 'thoughts/2026-12-25.md', content: 'The words of the last moment\n', createdTarget: true, kind: 'note' as const }
const startOnHome = () => { const goBackTo = vi.fn(); renderHook(() => useLeftPlaceBlock({ currentRoute: '/', goBackTo, needsVaultSetup: false })); return goBackTo }
const settle = async () => { await Promise.all(looks); await new Promise(resolve => setTimeout(resolve, 60)) }

it('a note that was never a file comes back in front with its words, and lands in its own file', async () => {
  vault = createMemoryVaultFsBlock({})
  writeHotDraftBlock({ ...DRAFT, updatedAt: new Date().toISOString() })
  const goBackTo = startOnHome()
  await waitFor(() => expect(goBackTo).toHaveBeenCalledWith('/new-thought'))
  const { result } = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(result.current.editorBody).toContain('The words of the last moment'))
  expect(result.current.targetPath).toBe(DRAFT.targetPath)
  await waitFor(async () => expect(await vault.fs.read(DRAFT.targetPath)).toContain('The words of the last moment'), { timeout: 4000 })
  // The save goes on after its file is there: ended here, it wrote the note into the vault of the test after this one
  await waitFor(() => expect(result.current).toMatchObject({ saving: false, lastSavedAt: expect.any(Number) }))
})

it('the Mac opens on its own tab, not on a note left there, and still brings back words that are in no file', async () => {
  vault = createMemoryVaultFsBlock({ 'old/x.md': 'x' })
  Object.assign(window, { electronAPI: { isElectron: true } })
  try {
    leavePlaceBlock('/thinking-space?file=a.md')
    const goBackTo = vi.fn()
    renderHook(() => useLeftPlaceBlock({ currentRoute: '/', goBackTo, needsVaultSetup: false }))
    await Promise.all(looks)
    expect(goBackTo).not.toHaveBeenCalled()
    cleanup()
    writeHotDraftBlock({ id: 'mac', targetPath: 'thoughts/mac.md', content: 'typed on the Mac', updatedAt: new Date().toISOString() } as never)
    renderHook(() => useLeftPlaceBlock({ currentRoute: '/', goBackTo, needsVaultSetup: false }))
    await waitFor(() => expect(goBackTo).toHaveBeenCalledWith('/new-thought'))
  } finally { delete (window as { electronAPI?: unknown }).electronAPI }
})

it('a long note is remembered by a short mark, not by its words', async () => {
  vault = createMemoryVaultFsBlock({})
  writeHotDraftBlock({ ...DRAFT, content: 'word '.repeat(50_000), updatedAt: new Date().toISOString() })
  expect(await unwrittenDraftBlock()).toMatchObject({ id: 'd1' })
  expect(localStorage.getItem('ltm-draft-brought-back')!.length).toBeLessThan(60)
  expect(await unwrittenDraftBlock()).toBeNull()
})

it('words the app ended on twice are offered from Home, not opened again', async () => {
  vault = createMemoryVaultFsBlock({})
  writeHotDraftBlock({ ...DRAFT, updatedAt: new Date().toISOString() })
  expect(await unwrittenDraftBlock()).toMatchObject({ id: 'd1' })
  const goBackTo = startOnHome()
  await settle()
  expect(goBackTo).not.toHaveBeenCalled()
  writeHotDraftBlock({ ...DRAFT, content: 'The words of the last moment, and more\n', updatedAt: new Date().toISOString() })
  expect(await unwrittenDraftBlock()).toMatchObject({ id: 'd1' })
})

it.each([
  ['a file that is there, whatever is in it', { files: { [DRAFT.targetPath]: 'Newer words from the Mac\n' }, draft: {} }],
  ['one from yesterday', { files: {}, draft: { updatedAt: new Date(Date.now() - 86_400_000).toISOString() } }],
  ['tasks', { files: {}, draft: { kind: 'tasks' as const } }],
])('leaves %s to be offered, and writes nothing', async (_what, { files, draft }) => {
  vault = createMemoryVaultFsBlock(files)
  writeHotDraftBlock({ ...DRAFT, updatedAt: new Date().toISOString(), ...draft })
  const goBackTo = startOnHome()
  await settle()
  expect(goBackTo).not.toHaveBeenCalled()
  for (const [path, text] of Object.entries(files)) expect(await vault.fs.read(path)).toBe(text)
})

it('a file that arrives before New Note opens keeps its text: the draft is only offered', async () => {
  vault = createMemoryVaultFsBlock({})
  writeHotDraftBlock({ ...DRAFT, updatedAt: new Date().toISOString() })
  const goBackTo = startOnHome()
  await waitFor(() => expect(goBackTo).toHaveBeenCalled())
  await vault.fs.write(DRAFT.targetPath, 'Newer words from the Mac\n')
  const { result } = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(result.current.recoverableDrafts).toHaveLength(1))
  await settle()
  expect(result.current.editorBody).not.toContain('last moment')
  expect(await vault.fs.read(DRAFT.targetPath)).toBe('Newer words from the Mac\n')
})
