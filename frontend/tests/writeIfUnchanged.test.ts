// A save goes only over the text it was made from (docs/contracts/DURABILITY.md): what another
// program, another window or iCloud put there meanwhile stays, and the caller is told.

import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { atomicWriteIfUnchangedBlock, FILE_CHANGED_MARK_BLOCK } from '../electron/src/lego_blocks/atomicWriteBlock'

const hooks = vi.hoisted(() => ({ afterRead: null as null | (() => Promise<void>) }))
vi.mock('fs/promises', async (original) => {
  const real = await original<typeof import('fs/promises')>()
  const readFile = async (...args: Parameters<typeof real.readFile>) => {
    const read = await real.readFile(...args)
    const then = hooks.afterRead
    hooks.afterRead = null
    await then?.()
    return read
  }
  return { ...real, readFile, default: { ...real, readFile } }
})

let dir: string
let note: string
const read = () => fsPromises.readFile(note, 'utf-8')
beforeEach(async () => {
  dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'unchanged-'))
  note = path.join(dir, 'a.md')
  await fsPromises.writeFile(note, 'first\n')
})
afterEach(async () => {
  hooks.afterRead = null
  await fsPromises.rm(dir, { recursive: true, force: true })
})
const left = async () => (await fsPromises.readdir(dir)).sort()

it('writes over the text it was made from', async () => {
  await atomicWriteIfUnchangedBlock(note, 'mine\n', 'first\n')
  expect(await read()).toBe('mine\n')
  expect(await left()).toEqual(['a.md'])
})

it('leaves what another program wrote since, also of the same length', async () => {
  await fsPromises.writeFile(note, 'other\n')
  await expect(atomicWriteIfUnchangedBlock(note, 'mine\n', 'first\n')).rejects.toThrow(FILE_CHANGED_MARK_BLOCK)
  expect(await read()).toBe('other\n')
  expect(await left()).toEqual(['a.md'])
})

it('leaves what is written while the file is being compared', async () => {
  hooks.afterRead = () => fsPromises.writeFile(note, 'other\n')
  await expect(atomicWriteIfUnchangedBlock(note, 'mine\n', 'first\n')).rejects.toThrow(FILE_CHANGED_MARK_BLOCK)
  expect(await read()).toBe('other\n')
})

it('writes when the file was only touched meanwhile', async () => {
  hooks.afterRead = () => fsPromises.utimes(note, new Date(), new Date())
  await atomicWriteIfUnchangedBlock(note, 'mine\n', 'first\n')
  expect(await read()).toBe('mine\n')
})

it('makes no file, and no folder, where the one it was read from is gone', async () => {
  const gone = path.join(dir, 'moved', 'a.md')
  await expect(atomicWriteIfUnchangedBlock(gone, 'mine\n', 'first\n')).rejects.toThrow(`${FILE_CHANGED_MARK_BLOCK} (gone)`)
  expect(await left()).toEqual(['a.md'])
})

it('makes a new file only where none is', async () => {
  await expect(atomicWriteIfUnchangedBlock(note, 'mine\n', null)).rejects.toThrow(FILE_CHANGED_MARK_BLOCK)
  expect(await read()).toBe('first\n')
  await atomicWriteIfUnchangedBlock(path.join(dir, 'new', 'b.md'), 'mine\n', null)
  expect(await fsPromises.readFile(path.join(dir, 'new', 'b.md'), 'utf-8')).toBe('mine\n')
})

it('compares bytes as bytes', async () => {
  await fsPromises.writeFile(note, Buffer.from([1, 0xff, 3]))
  await expect(atomicWriteIfUnchangedBlock(note, Buffer.from([9]), Buffer.from([1, 0xfe, 3]))).rejects.toThrow(FILE_CHANGED_MARK_BLOCK)
  await atomicWriteIfUnchangedBlock(note, Buffer.from([9]), Buffer.from([1, 0xff, 3]))
  expect([...await fsPromises.readFile(note)]).toEqual([9])
})

it('leaves a file that is not UTF-8 as it is, since the text of it is not all of it', async () => {
  const latin = Buffer.from('caf\u00e9 au lait\n', 'latin1')
  await fsPromises.writeFile(note, latin)
  const shown = latin.toString('utf-8')
  await expect(atomicWriteIfUnchangedBlock(note, `${shown}more`, shown)).rejects.toThrow('not plain UTF-8')
  expect((await fsPromises.readFile(note)).equals(latin)).toBe(true)
  await fsPromises.writeFile(note, '\uFEFFmarked')
  await atomicWriteIfUnchangedBlock(note, '\uFEFFmarked, and more', '\uFEFFmarked')
  expect(await read()).toBe('\uFEFFmarked, and more')
})
