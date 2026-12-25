import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deletePathBlock } from '../electron/src/lego_blocks/deletePathBlock'

const trash = vi.hoisted(() => ({ item: vi.fn<(full: string) => Promise<void>>() }))
const electronMock = vi.hoisted(() => () => ({ shell: { trashItem: trash.item } }))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron', electronMock)

let dir = ''
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'delete-path-')); trash.item.mockReset().mockResolvedValue() })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

describe('deleting a path in the vault', () => {
  it('without `recursive`, refuses a folder with anything in it and leaves it untouched', async () => {
    mkdirSync(join(dir, 'notes'))
    writeFileSync(join(dir, 'notes', 'mine.md'), 'mine')
    await expect(deletePathBlock(join(dir, 'notes'), false)).rejects.toThrow(/not empty/i)
    expect(readFileSync(join(dir, 'notes', 'mine.md'), 'utf8')).toBe('mine')
  })
  it('without `recursive`, a hidden file or an empty folder inside counts as something', async () => {
    mkdirSync(join(dir, 'a', 'inner'), { recursive: true })
    await expect(deletePathBlock(join(dir, 'a'), false)).rejects.toThrow()
    mkdirSync(join(dir, 'b'))
    writeFileSync(join(dir, 'b', '.waiting.icloud'), '')
    await expect(deletePathBlock(join(dir, 'b'), false)).rejects.toThrow()
    expect(existsSync(join(dir, 'a', 'inner')) && existsSync(join(dir, 'b', '.waiting.icloud'))).toBe(true)
  })
  it('without `recursive`, removes an empty folder and a file', async () => {
    mkdirSync(join(dir, 'empty'))
    writeFileSync(join(dir, 'one.md'), 'x')
    await deletePathBlock(join(dir, 'empty'), false)
    await deletePathBlock(join(dir, 'one.md'), false)
    expect(existsSync(join(dir, 'empty')) || existsSync(join(dir, 'one.md'))).toBe(false)
  })
  it("without `recursive`, a folder holding only Finder's .DS_Store is empty; with anything beside it, it is not", async () => {
    mkdirSync(join(dir, 'shown'))
    writeFileSync(join(dir, 'shown', '.DS_Store'), 'finder')
    await deletePathBlock(join(dir, 'shown'), false)
    expect(existsSync(join(dir, 'shown'))).toBe(false)
    mkdirSync(join(dir, 'kept'))
    writeFileSync(join(dir, 'kept', '.DS_Store'), 'finder')
    writeFileSync(join(dir, 'kept', 'mine.md'), 'mine')
    await expect(deletePathBlock(join(dir, 'kept'), false)).rejects.toThrow()
    expect(readFileSync(join(dir, 'kept', 'mine.md'), 'utf8')).toBe('mine')
    expect(existsSync(join(dir, 'kept', '.DS_Store'))).toBe(true)
  })
  it('of a link removes the link, never what it points at', async () => {
    mkdirSync(join(dir, 'real'))
    writeFileSync(join(dir, 'real', 'mine.md'), 'mine')
    symlinkSync(join(dir, 'real'), join(dir, 'link'))
    await deletePathBlock(join(dir, 'link'), false)
    expect(readFileSync(join(dir, 'real', 'mine.md'), 'utf8')).toBe('mine')
  })
  it('says so when there is nothing there', async () => {
    await expect(deletePathBlock(join(dir, 'gone'), false)).rejects.toThrow()
    await expect(deletePathBlock(join(dir, 'gone'), true)).rejects.toThrow(/ENOENT/)
    expect(trash.item).not.toHaveBeenCalled()
  })
  it("with `recursive`, the person's own Delete, moves a file or a whole folder to the Trash and erases nothing", async () => {
    mkdirSync(join(dir, 'all', 'of', 'it'), { recursive: true })
    writeFileSync(join(dir, 'mine.md'), 'mine')
    await deletePathBlock(join(dir, 'all'), true)
    await deletePathBlock(join(dir, 'mine.md'), true)
    expect(trash.item.mock.calls).toEqual([[join(dir, 'all')], [join(dir, 'mine.md')]])
    // The made-up Trash took nothing, so what is still there was not erased beside it.
    expect(existsSync(join(dir, 'all', 'of', 'it')) && readFileSync(join(dir, 'mine.md'), 'utf8')).toBe('mine')
  })
  it('with `recursive`, a link goes to the Trash as the link, and what it points at stays', async () => {
    mkdirSync(join(dir, 'real'))
    writeFileSync(join(dir, 'real', 'mine.md'), 'mine')
    mkdirSync(join(dir, 'trash'))
    symlinkSync(join(dir, 'real'), join(dir, 'link'))
    symlinkSync(join(dir, 'real', 'mine.md'), join(dir, 'link.md'))
    trash.item.mockImplementation(async full => { renameSync(full, join(dir, 'trash', basename(full))) })
    await deletePathBlock(join(dir, 'link'), true)
    await deletePathBlock(join(dir, 'link.md'), true)
    for (const name of ['link', 'link.md']) expect(lstatSync(join(dir, 'trash', name)).isSymbolicLink()).toBe(true)
    expect(readFileSync(join(dir, 'real', 'mine.md'), 'utf8')).toBe('mine')
  })
  it('leaves it where it is when there is no Trash, and says so', async () => {
    trash.item.mockRejectedValue(new Error('no trash on this volume'))
    writeFileSync(join(dir, 'mine.md'), 'mine')
    await expect(deletePathBlock(join(dir, 'mine.md'), true)).rejects.toThrow(/left where it is/)
    expect(readFileSync(join(dir, 'mine.md'), 'utf8')).toBe('mine')
  })
})
