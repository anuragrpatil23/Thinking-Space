// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerTabDataFoldersBlock, resetTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { trashTabFilesOrch } from '@/services/orchestrators/tabFileTrashOrch'

const TAB = 'my-money'
const trash = vi.fn(async (input: { paths: string[] }) => ({ trashed: input.paths, kept: [], cancelled: false }))
const clicked = (active: boolean) => Object.defineProperty(navigator, 'userActivation', { value: { isActive: active }, configurable: true })

beforeEach(() => {
  resetTabDataFoldersBlock()
  registerTabDataFoldersBlock(TAB, [{ path: 'Work/MARKED-FOR-DELETION' }])
  ;(window as unknown as { electronAPI: object }).electronAPI = { tabFilesTrash: trash }
  trash.mockClear()
})
afterEach(() => { delete (window as unknown as { electronAPI?: object }).electronAPI })

describe('moving marked files to the Trash', () => {
  it('only from the person\'s click', async () => {
    clicked(false)
    await expect(trashTabFilesOrch(TAB, 'Work/MARKED-FOR-DELETION', ['Work/MARKED-FOR-DELETION/a.pdf'])).rejects.toThrow(/click/)
    expect(trash).not.toHaveBeenCalled()
  })

  it('only files directly in the one folder named, which is the tab\'s', async () => {
    clicked(true)
    await expect(trashTabFilesOrch(TAB, 'Work', ['Work/a.pdf'])).rejects.toThrow(/not one of this tab/)
    await expect(trashTabFilesOrch(TAB, 'Work/MARKED-FOR-DELETION', ['Work/MARKED-FOR-DELETION/sub/a.pdf'])).rejects.toThrow(/directly in/)
    await expect(trashTabFilesOrch(TAB, 'Work/MARKED-FOR-DELETION', ['Work/other.pdf'])).rejects.toThrow(/directly in/)
    expect(trash).not.toHaveBeenCalled()
  })

  it('hands the files to the desktop app, which asks the person, and says what was moved', async () => {
    clicked(true)
    const result = await trashTabFilesOrch(TAB, 'Work/MARKED-FOR-DELETION', ['Work/MARKED-FOR-DELETION/a.pdf'])
    expect(trash).toHaveBeenCalledWith(expect.objectContaining({ folder: 'Work/MARKED-FOR-DELETION', paths: ['Work/MARKED-FOR-DELETION/a.pdf'] }))
    expect(result.trashed).toEqual(['Work/MARKED-FOR-DELETION/a.pdf'])
  })
})
