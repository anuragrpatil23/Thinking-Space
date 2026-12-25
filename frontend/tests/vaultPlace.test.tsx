// @vitest-environment jsdom
// The iPhone's folder renamed or moved after it was chosen: followed, said once, and nothing kept under the name
// it was chosen by is touched. That the shell leads that name to it is tried by scripts/ios-write/try.sh.
import fs from 'node:fs'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const phone = vi.hoisted(() => ({ place: '' }))
vi.mock('@/services/lego_blocks/units/folderPickerPluginBlock', () => ({ folderPickerPluginBlock: { restoreBookmark: async () => ({ url: phone.place }) } }))
const notice = vi.hoisted(() => vi.fn())
vi.mock('@/services/lego_blocks/units/tabNoticeBlock', async original => ({ ...await original<object>(), showTabNoticeBlock: notice }))

import { Capacitor } from '@capacitor/core'
import { useVaultSetupGateBlock } from '@/components/lego_blocks/hooks/shared/useVaultSetupGateBlock'
import { clearHotDraftBlock, readHotDraftsBlock, writeHotDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { folderIsInBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import { getStoredVaultRoot, setStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { configuredVaultNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'
import { vaultChosenBlock, vaultPlaceBlock } from '@/services/lego_blocks/units/vaultPlaceBlock'

const DRIVE = '/private/var/mobile/Library/Mobile Documents/com~apple~CloudDocs'
const ROOT = `cap-picker:${DRIVE}/Notes`
beforeEach(() => {
  localStorage.clear()
  notice.mockReset()
  notice.mockImplementation(shown)
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
  setStoredVaultRoot(ROOT)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

/** The page draws it, which is when the person has been told. */
const shown = ({ onShown }: { onShown?: () => void }) => { onShown?.() }
const said = (text: string) => expect.objectContaining({ text })
const comeBack = () => document.dispatchEvent(new Event('visibilitychange'))
const settled = () => new Promise(done => setTimeout(done, 0))

it('is followed, and said once; the name everything is kept under stays', async () => {
  phone.place = `${DRIVE}/Notes`.replace('/private', '')
  renderHook(() => useVaultSetupGateBlock())
  await settled()
  expect(notice).not.toHaveBeenCalled()
  phone.place = `${DRIVE}/My notes`
  comeBack()
  await waitFor(() => expect(notice).toHaveBeenCalledWith(said('Your folder is now “My notes”.')))
  comeBack()
  await settled()
  expect(notice).toHaveBeenCalledTimes(1)
  expect(getStoredVaultRoot()).toBe(ROOT)
  expect(configuredVaultNameBlock()).toBe('My notes')
  phone.place = `${DRIVE}/Old/My notes`
  comeBack()
  await waitFor(() => expect(notice).toHaveBeenLastCalledWith(said('Your folder “My notes” was moved. It is still open here.')))
})

it('the app ended before it was on the screen: said at the next start, and not when the folder has its old name again', async () => {
  notice.mockImplementation(() => {})
  phone.place = `${DRIVE}/My notes`
  const { unmount } = renderHook(() => useVaultSetupGateBlock())
  await waitFor(() => expect(notice).toHaveBeenCalledTimes(1))
  expect(configuredVaultNameBlock()).toBe('My notes')
  unmount()
  renderHook(() => useVaultSetupGateBlock())
  await waitFor(() => expect(notice).toHaveBeenCalledTimes(2))
  expect(notice).toHaveBeenLastCalledWith(said('Your folder is now “My notes”.'))
  phone.place = `${DRIVE}/Notes`
  comeBack()
  await settled()
  expect(notice).toHaveBeenCalledTimes(2)
  expect(configuredVaultNameBlock()).toBe('Notes')
})

it('another folder that is chosen has its own place', async () => {
  phone.place = `${DRIVE}/My notes`
  renderHook(() => useVaultSetupGateBlock())
  await waitFor(() => expect(vaultPlaceBlock()).toContain('My notes'))
  setStoredVaultRoot(`cap-picker:${DRIVE}/Work`)
  expect(configuredVaultNameBlock()).toBe('Work')
})

it('a folder chosen anew: its place is where it was picked, whatever name it is kept under', async () => {
  phone.place = `${DRIVE}/My notes`
  renderHook(() => useVaultSetupGateBlock())
  await waitFor(() => expect(vaultPlaceBlock()).toContain('My notes'))
  notice.mockReset()
  // Another one, made where the first was when it was chosen
  setStoredVaultRoot(vaultChosenBlock({ url: `${DRIVE}/Notes`, name: `${DRIVE}/Notes (2)` }))
  expect(configuredVaultNameBlock()).toBe('Notes')
  // The first one again, where it is by now
  phone.place = `${DRIVE}/My notes`
  setStoredVaultRoot(vaultChosenBlock({ url: phone.place, name: `${DRIVE}/Notes` }))
  comeBack()
  await settled()
  expect([getStoredVaultRoot(), configuredVaultNameBlock()]).toEqual([ROOT, 'My notes'])
  expect(notice).not.toHaveBeenCalled()
})

it('words not saved yet: for their own note in their own folder, and in another a new note, never one of its notes', () => {
  const draft = { id: 'a', kind: 'note' as const, targetPath: 'Inbox/a.md', content: 'typed', updatedAt: '2026-12-25T00:00:00.000Z', createdTarget: true }
  writeHotDraftBlock(draft)
  writeHotDraftBlock({ ...draft, id: 'b', kind: 'tasks' })
  setStoredVaultRoot(`cap-picker:${DRIVE}/Work`)
  expect(readHotDraftsBlock()).toEqual([{ ...draft, targetPath: null, createdTarget: false }])
  // Typing there loses nothing of the first folder's
  writeHotDraftBlock({ ...draft, id: 'c' })
  clearHotDraftBlock('c')
  setStoredVaultRoot(ROOT)
  expect(readHotDraftsBlock()).toEqual([draft, { ...draft, id: 'b', kind: 'tasks' }])
})

it('where it is, in the words of the Files app', () => {
  expect(folderIsInBlock(`${DRIVE}/Notes`, 'This iPhone')).toBe('iCloud Drive')
  expect(folderIsInBlock('/private/var/mobile/Containers/Shared/AppGroup/X/File Provider Storage/Notes', 'This iPad')).toBe('On My iPad')
})

it('`cap sync` in a worktree has not left its own way to node_modules in the project', () => {
  const paths = [...fs.readFileSync('ios/App/CapApp-SPM/Package.swift', 'utf8').matchAll(/path: "([^"]+)"/g)].map(([, path]) => path)
  expect(paths.filter(path => !path.startsWith('../../../node_modules/'))).toEqual([])
})
