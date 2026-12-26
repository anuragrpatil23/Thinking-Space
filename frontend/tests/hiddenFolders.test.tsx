// @vitest-environment jsdom
// Folders the person hid: out of sight everywhere files are shown, and still read, so that links and projects go on.
import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useExplorerFoldersBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFoldersBlock'
import FoldersLeftOutDialogBlock from '@/components/lego_blocks/integrations/FoldersLeftOutDialogBlock'
import { explorerRowMenuEntriesBlock } from '@/components/lego_blocks/units/explorerRowMenuBlock'
import { HiddenFoldersLineBlock } from '@/components/lego_blocks/units/ui/HiddenFoldersLineBlock'
import { deleteDb, getNodeByPath } from '@/services/lego_blocks/integrations/dbBlock'
import { fetchFolderChildrenBlock, invalidateFolderChildrenBlock } from '@/services/lego_blocks/integrations/folderChildrenCacheBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { foldersToTickBlock, waysOfFolderBlock } from '@/services/lego_blocks/units/foldersLeftOutBlock'
import { hiddenFoldersBlock, isInHiddenFolderBlock, setHiddenFoldersBlock, showHiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { tellFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { setFoldersLeftOutBlock } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { readLatestNotesOrch } from '@/services/orchestrators/latestNotesOrch'
import { searchVaultOrch } from '@/services/orchestrators/vaultSearchOrch'
import { smartSync } from '@/services/orchestrators/vaultSyncOrch'
import { hideFolderOrch, initAiActivityPrefsRoamingOrch, readVaultUiPreferencesOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

let vault: ReturnType<typeof createDiskVaultBlock>
beforeEach(() => {
  resetVaultCacheBlock()
  vault = createDiskVaultBlock({
    'journal/beans.md': noteText({ uuid: 'a' }),
    'archive/old/beans.md': noteText({ uuid: 'b' }),
    'archive 2/beans.md': noteText({ uuid: 'c' }),
  })
  setVaultFSInstance(vault.fs)
  for (const path of ['', 'archive']) invalidateFolderChildrenBlock(path)
})
afterEach(async () => { cleanup(); showHiddenFoldersBlock(false); setHiddenFoldersBlock([]); setFoldersLeftOutBlock([]); await deleteDb() })

const found = async () => (await searchVaultOrch('beans')).hits.map(hit => hit.path).sort()

describe('a hidden folder', () => {
  it('is gone from search, the last notes and the folder pickers, and only it', async () => {
    await smartSync()
    expect(await found()).toHaveLength(3)
    await hideFolderOrch('archive')
    expect(await found()).toEqual(['archive 2/beans.md', 'journal/beans.md'])
    expect((await readLatestNotesOrch(9)).map(note => note.path)).not.toContain('archive/old/beans.md')
    expect(await fetchFolderChildrenBlock('')).toEqual(['archive 2', 'journal'])
    await hideFolderOrch('archive', false)
    expect(await found()).toHaveLength(3)
    expect(await fetchFolderChildrenBlock('')).toContain('archive')
  })
  it('is still read, so that a link to its notes opens them, and keeps its files', async () => {
    await hideFolderOrch('archive')
    await smartSync()
    expect(await getNodeByPath('archive/old/beans.md')).toBeTruthy()
    expect(vault.files.has('archive/old/beans.md')).toBe(true)
    expect((await readVaultUiPreferencesOrch()).foldersHidden).toEqual(['archive'])
  })
  it('stays hidden when it, or the folder it is in, is renamed', async () => {
    await initAiActivityPrefsRoamingOrch()
    await hideFolderOrch('archive/old')
    tellFileMovedBlock('archive', 'attic')
    await waitFor(() => expect(hiddenFoldersBlock()).toEqual(['attic/old']))
  })
  it('leaves the file list, and is there again while the hidden ones are shown', async () => {
    const load = vi.fn(async (path: string) => (path ? { folders: ['old'], files: [] } : { folders: ['archive', 'journal'], files: ['a.md'] }))
    const { result } = renderHook(() => useExplorerFoldersBlock(load, false))
    await act(() => result.current.loadPath(''))
    act(() => setHiddenFoldersBlock(['archive']))
    expect(result.current.getNode('').folders).toEqual(['journal'])
    render(<HiddenFoldersLineBlock />)
    fireEvent.click(screen.getByText('Show 1 hidden folder'))
    expect(result.current.getNode('').folders).toEqual(['archive', 'journal'])
    fireEvent.click(screen.getByText('Hide them again'))
    expect(result.current.getNode('').folders).toEqual(['journal'])
  })
  it('is hidden and shown from its own menu, and a file is not', () => {
    const menu = (path: string, kind: 'file' | 'folder', ios = false) => explorerRowMenuEntriesBlock({ x: 0, y: 0, path, kind }, { onHideFolder: vi.fn(), runContextAction: vi.fn(), beginInlineRename: vi.fn() } as never, ios).map(entry => ('label' in entry ? entry.label : ''))
    expect(menu('archive', 'folder')).toContain('Hide folder')
    expect(menu('archive', 'folder', true)).toContain('Hide folder')
    expect(menu('a.md', 'file')).not.toContain('Hide folder')
    setHiddenFoldersBlock(['archive'])
    expect(menu('archive', 'folder')).toContain('Stop hiding')
    expect([isInHiddenFolderBlock('archive/old/x.md'), isInHiddenFolderBlock('archive 2/x.md')]).toEqual([true, false])
  })
})

describe('choosing the folders', () => {
  it('ticks several and saves them at once', async () => {
    const onClose = vi.fn()
    render(<FoldersLeftOutDialogBlock onClose={onClose} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Show archive' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archive 2' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Search in journal' }))
    expect(hiddenFoldersBlock()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(hiddenFoldersBlock()).toEqual(['archive', 'archive 2'])
    expect((await readVaultUiPreferencesOrch()).foldersNotIndexed).toEqual(['journal'])
  })
  it('a folder in a hidden one is hidden with it, and has its own ticks again afterwards', () => {
    const left = { foldersHidden: ['a'], foldersNotIndexed: ['a/b'] }
    expect(waysOfFolderBlock(left, 'a/b')).toMatchObject({ isShownByParent: false, isShown: false, isSearched: false })
    expect(waysOfFolderBlock({ ...left, foldersHidden: [] }, 'a/b')).toMatchObject({ isShown: true, isSearched: false })
  })
  it('finds a folder by its name wherever it is, and shows one that is no longer there', () => {
    const given = { children: new Map([['', ['a']]]), open: new Set<string>(), indexed: ['a', 'a/plans', 'plans'], left: { foldersHidden: ['gone'], foldersNotIndexed: [] } }
    expect(foldersToTickBlock({ ...given, query: 'plan' }).map(row => [row.path, row.where])).toEqual([['a/plans', 'a'], ['plans', undefined]])
    expect(foldersToTickBlock({ ...given, query: '' }).map(row => row.path)).toEqual(['a', 'gone'])
  })
})
