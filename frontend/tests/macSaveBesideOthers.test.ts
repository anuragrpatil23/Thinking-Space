// @vitest-environment jsdom
// The Mac's save beside iCloud, an agent, Obsidian or a second window: the real saveMarkdownDocument over
// the real write of main, on a real folder. Another text put there during a save is never written over
// unseen. The phone's: phoneSaveBesideIcloud.test.ts.

import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { MarkdownDocumentConflictError, readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import * as mainWrites from '../electron/src/lego_blocks/atomicWriteBlock'

const { atomicWriteFileBlock, atomicWriteBytesBlock } = mainWrites

const held = vi.hoisted(() => ({ vault: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), getVaultFS: () => held.vault }))

let dir: string
let count = 0
/** A new name each time: what was read is remembered by name. */
let note = ''
/** What the other one does, by when: before the write of the note itself, or right after it. */
let other: { before?: () => Promise<void>; after?: () => Promise<void> } = {}
const at = (name: string) => path.join(dir, name)
const put = (text: string) => () => fsPromises.writeFile(at(note), text)

beforeEach(async () => {
  dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'mac-save-'))
  note = `a${count++}.md`
  await fsPromises.writeFile(at(note), 'one\n')
  other = {}
  const once = async (key: 'before' | 'after', name: string) => {
    const act = name === note ? other[key] : undefined
    if (act) { other[key] = undefined; await act() }
  }
  // As main answers (vaultFilesIpcBlock.ts), and as Electron hands an error on: its words only
  const answer = async (work: () => Promise<unknown>) => { try { return await work() } catch (error) { throw new Error(`Error invoking remote method 'vault': ${String(error)}`) } }
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
    isElectron: true,
    read: (_: string, name: string) => answer(() => fsPromises.readFile(at(name), 'utf-8')),
    stat: (_: string, name: string) => answer(async () => { const stat = await fsPromises.stat(at(name)); return { mtime: stat.mtimeMs / 1000, size: stat.size } }),
    exists: (_: string, name: string) => fsPromises.access(at(name)).then(() => true, () => false),
    list: (_: string, name: string) => answer(async () => {
      const all = await fsPromises.readdir(at(name), { withFileTypes: true })
      return { files: all.filter(each => each.isFile()).map(each => each.name), folders: all.filter(each => each.isDirectory()).map(each => each.name) }
    }),
    mkdir: (_: string, name: string) => fsPromises.mkdir(at(name), { recursive: true }),
    deletePath: (_: string, name: string) => fsPromises.rm(at(name)),
    write: (_: string, name: string, text: string, expected?: string | null) => answer(async () => {
      await once('before', name)
      if (expected === undefined) await atomicWriteFileBlock(at(name), text)
      else await mainWrites.atomicWriteIfUnchangedBlock(at(name), text, expected)
      await once('after', name)
    }),
    writeBytesBase64: (_: string, name: string, bytes: string, expected?: string | null) => answer(async () => {
      await once('before', name)
      if (expected === undefined) await atomicWriteBytesBlock(at(name), Buffer.from(bytes, 'base64'))
      else await mainWrites.atomicWriteIfUnchangedBlock(at(name), Buffer.from(bytes, 'base64'), expected === null ? null : Buffer.from(expected, 'base64'))
    }),
  } })
  held.vault = new ElectronVaultFS(dir)
})
afterEach(async () => {
  Reflect.deleteProperty(window, 'electronAPI')
  await fsPromises.rm(dir, { recursive: true, force: true })
})

const inFile = () => fsPromises.readFile(at(note), 'utf-8')
const save = (content: string, base: { mtime: number; hash: string }) => saveMarkdownDocument({ path: note, content, baseMtime: base.mtime, baseHash: base.hash })

it('a text put there between the look and the write stays, and the page is given it', async () => {
  const base = await readMarkdownDocument(note)
  other.before = put('one\ntheirs\n')
  const error = await save('one\nmine\n', base).then(() => null, (reason: unknown) => reason)
  expect(await inFile()).toBe('one\ntheirs\n')
  expect(error).toBeInstanceOf(MarkdownDocumentConflictError)
  expect((error as MarkdownDocumentConflictError).currentContent).toBe('one\ntheirs\n')
})

it('a text put there right after our write is seen by the next save', async () => {
  const base = await readMarkdownDocument(note)
  other.after = put('one\ntheirs\n')
  const saved = await save('one\nmine\n', base)
  await expect(save('one\nmine, and more\n', saved)).rejects.toBeInstanceOf(MarkdownDocumentConflictError)
  expect(await inFile()).toBe('one\ntheirs\n')
})

it('a note that was moved away during the save is not made again in the old place', async () => {
  const base = await readMarkdownDocument(note)
  other.before = () => fsPromises.rename(at(note), at('moved.md'))
  await expect(save('one\nmine\n', base)).rejects.toThrow('not there any more')
  expect(await fsPromises.readdir(dir)).not.toContain(note)
  expect(await fsPromises.readFile(at('moved.md'), 'utf-8')).toBe('one\n')
})

it('a new note does not take a name something else took in the same moment', async () => {
  note = 'new.md'
  other.before = put('theirs')
  await expect((held.vault as ElectronVaultFS).create(note, 'mine')).rejects.toThrow('File already exists')
  expect(await inFile()).toBe('theirs')
})

it('bytes are held to the same rule', async () => {
  const vault = held.vault as ElectronVaultFS
  const old = await vault.readBytes(note)
  other.before = put('theirs')
  await expect(vault.writeBytes(note, new Uint8Array([1]), { expected: old })).rejects.toMatchObject({ code: 'VAULT_FILE_CHANGED', isGone: false })
  expect(await inFile()).toBe('theirs')
})
