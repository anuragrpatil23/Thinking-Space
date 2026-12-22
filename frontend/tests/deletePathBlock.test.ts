import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deletePathBlock } from '../electron/src/lego_blocks/deletePathBlock'

let dir = ''
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'delete-path-')) })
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
  it('says so when there is nothing there, and with `recursive` takes a whole folder', async () => {
    await expect(deletePathBlock(join(dir, 'gone'), false)).rejects.toThrow()
    mkdirSync(join(dir, 'all', 'of', 'it'), { recursive: true })
    await deletePathBlock(join(dir, 'all'), true)
    expect(existsSync(join(dir, 'all'))).toBe(false)
  })
})
