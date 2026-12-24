// @vitest-environment jsdom
// A save on the phone while iCloud brings the same note from the Mac, and every other write of the vault there:
// one way, in one step, never over something newer. docs/contracts/DURABILITY.md.

import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { writeDurableDraftBlock, readAllDraftsBlock, resolveDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { saveMarkdownDocument, readMarkdownDocument, MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'
import { readTableDocument, saveTableDocument, TableDocumentConflictError } from '@/services/orchestrators/tableDocumentsOrch'

const made = vi.hoisted(() => ({ now: null as null | ReturnType<typeof import('./helpers/madeUpPhoneBlock')['madeUpPhoneBlock']> }))
vi.mock('@capacitor/core', async original => {
  made.now = (await import('./helpers/madeUpPhoneBlock')).madeUpPhoneBlock()
  return { ...await original<object>(), registerPlugin: () => made.now!.shell }
})

const NOTE = 'vault/a.md'
const MAC = 'written on the Mac'
const vault = new CapacitorVaultFS('vault')
const phone = () => made.now!.phone
const texts = () => [...phone().files.values()].join('\n---\n')
/** The Mac's version lands while the new text is on its way to this file. */
const landing = (file: string) => { phone().beforeSwap = at => { if (at === file) { phone().files.set(`vault/${file}`, MAC); phone().beforeSwap = null } } }

beforeEach(async () => {
  await import('@capacitor/core')
  Object.assign(phone(), { beforeSwap: null, writes: [], left: [], delays: [] })
  phone().files.clear(); phone().waits.clear(); phone().neverComes.clear(); localStorage.clear()
  setVaultFSInstance(vault)
})

describe('a version from the Mac that comes during a save', () => {
  it('is not written over: the save says so, with the text that is there now', async () => {
    phone().files.set(NOTE, 'old')
    const { mtime, hash, content } = await readMarkdownDocument('a.md')
    landing('a.md')
    const error = await saveMarkdownDocument({ path: 'a.md', content: 'typed', baseMtime: mtime, baseHash: hash, baseContent: content }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(MarkdownDocumentConflictError)
    expect((error as MarkdownDocumentConflictError).currentContent).toBe(MAC)
    expect(phone().files.get(NOTE)).toBe(MAC)
  })
  it('the same for a table', async () => {
    phone().files.set('vault/t.csv', '\ufeffa,b\n1,2\n')
    const { document, mtime, hash } = await readTableDocument('t.csv')
    const saved = await saveTableDocument({ path: 't.csv', document, baseMtime: mtime, baseHash: hash })
    landing('t.csv')
    await expect(saveTableDocument({ path: 't.csv', document, baseMtime: saved.mtime, baseHash: saved.hash })).rejects.toBeInstanceOf(TableDocumentConflictError)
    expect(phone().files.get('vault/t.csv')).toBe(MAC)
  })
  it('and for a change read, made and written back, and for a new note', async () => {
    phone().files.set(NOTE, 'old')
    landing('a.md')
    await expect(vault.process('a.md', text => `${text}!`)).rejects.toBeInstanceOf(VaultFileChangedError)
    expect(phone().files.get(NOTE)).toBe(MAC)
    landing('new.md')
    await expect(vault.create('new.md', 'mine')).rejects.toThrow('File already exists')
    expect(texts()).not.toContain('mine')
  })
  it('a note deleted elsewhere is not made again', async () => {
    phone().files.set(NOTE, 'old')
    phone().beforeSwap = () => { phone().files.delete(NOTE) }
    await expect(vault.write('a.md', 'typed', { expected: 'old' })).rejects.toMatchObject({ isGone: true })
    expect(phone().files.has(NOTE)).toBe(false)
  })
})

it('a file iCloud holds up: the save fails in words, and the old text stands', async () => {
  phone().files.set(NOTE, 'old'); phone().waits.add('a.md')
  await expect(vault.write('a.md', 'typed')).rejects.toThrow('Not saved yet: iCloud is still bringing this file')
  expect(phone().files.get(NOTE)).toBe('old')
})

describe('one file, one change after the other', () => {
  it('the text given last is the one that stays', async () => {
    phone().delays = [20, 0]
    await Promise.all([vault.write('a.md', 'first'), vault.write('a.md', 'second')])
    expect(phone().files.get(NOTE)).toBe('second')
  })
  it('a draft that is settled during its write does not come back', async () => {
    phone().delays = [20]
    const written = writeDurableDraftBlock({ id: 'd', targetPath: 'a.md', content: 'x', updatedAt: '2026-12-24T10:00:00.000Z', createdTarget: false })
    await Promise.resolve()
    await new Promise(done => setTimeout(done, 5))
    await resolveDraftBlock('d')
    await written
    expect(await readAllDraftsBlock()).toEqual([])
  })
  it('one file that waits holds up no other', async () => {
    phone().delays = [200, 0]
    const slow = vault.write('a.md', 'slow')
    await vault.write('b.md', 'quick')
    expect(phone().files.has(NOTE)).toBe(false)
    await slow
  })
})

describe('a note iCloud has yet to bring', () => {
  it('holds up no save, no other note and no sync', async () => {
    phone().files.set('vault/b.md', 'here'); phone().neverComes.add('far.md')
    void vault.read('far.md')
    await vault.write('a.md', 'typed')
    expect(await vault.read('b.md')).toBe('here')
    expect(await vault.readAside('b.md')).toBe('here')
  })
  it('what is read after a save is never the text from before it', async () => {
    phone().files.set(NOTE, 'old'); phone().readDelays = [30]
    const early = vault.read('a.md')
    await new Promise(done => setTimeout(done, 5))
    const saved = vault.write('a.md', 'new')
    expect(await vault.read('a.md')).toBe('new')
    await Promise.all([early, saved])
  })
})

describe('nothing writes a file of the vault another way', () => {
  it('not the vault itself, whatever is written', async () => {
    await vault.write('a.md', 'x'); await vault.writeBytes('b.bin', new Uint8Array([1, 2])); await vault.create('c.md', 'y'); await vault.process('a.md', text => `${text}2`)
    expect(phone().writes).toEqual(['a.md', 'b.bin', 'c.md', 'a.md'])
  })

  const read = (folder: string, name: RegExp): { file: string; text: string }[] => fs.readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter(file => name.test(file)).map(file => ({ file: file.split(path.sep).join('/'), text: fs.readFileSync(path.join(folder, file), 'utf8') }))
  it('nor any code of the app: the Filesystem plugin takes any path, and removes a file before it puts the new one there', () => {
    expect(read(path.resolve('src'), /\.tsx?$/).filter(({ text }) => text.includes('@capacitor/filesystem')).map(({ file }) => file)).toEqual([])
  })
  // The tab cards' pictures are no files of the vault: they are written in the app's own caches folder, and nowhere else.
  it('nor the shell, outside VaultFileWrite.swift', () => {
    const pictures = read(path.resolve('ios/App/App'), /^TabPictures\.swift$/)[0].text
    expect(pictures.match(/\.write\(to:[^\n]*/g)).toEqual(['.write(to: Self.file(tab, look), options: [.atomic, .completeFileProtection])'])
    expect(pictures).toContain('folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)')
    const found = read(path.resolve('ios/App/App'), /\.swift$/).filter(({ file, text }) => !['VaultFileWrite.swift', 'TabPictures.swift'].includes(file)
      && /\.write\(to:|\bcreateFile\(|replaceItem|FileHandle\(for(Writing|Updating)|\brename\(/.test(text))
    expect(found.map(({ file }) => file)).toEqual([])
  })
})
