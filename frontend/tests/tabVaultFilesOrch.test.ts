import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { appendTabLogRowOrch, defineTabLogOrch, onTabDataChangedOrch } from '@/services/orchestrators/tabDataOrch'
import {
  changeTabVaultTextOrch,
  listTabVaultFilesOrch,
  readTabVaultNoteOrch,
  readTabVaultTextOrch,
  TabVaultFileChangedBlock,
  writeTabVaultTextOrch,
} from '@/services/orchestrators/tabVaultFilesOrch'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'

// A made-up folder on the disk, reached the way the desktop reaches one: the errors are the system's own.
const TAB = 'garden'
let root: string
let fs: VaultFS
const put = async (path: string, text: string) => {
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), text)
}
const onDisk = (path: string) => readFile(join(root, path), 'utf8')

function folderFs(): VaultFS {
  const at = (path: string) => join(root, path)
  const refuse = () => Promise.reject(new Error('not used'))
  return {
    read: path => readFile(at(path), 'utf8'),
    write: (path, data) => writeFile(at(path), data),
    readBytes: refuse, writeBytes: refuse, create: refuse, walkVault: refuse, process: refuse, delete: refuse,
    list: async (path) => {
      const entries = await readdir(at(path), { withFileTypes: true })
      return { files: entries.filter(e => e.isFile()).map(e => e.name), folders: entries.filter(e => e.isDirectory()).map(e => e.name) }
    },
    stat: async (path) => {
      const s = await stat(at(path))
      return { size: s.size, mtime: s.mtimeMs / 1000 }
    },
    exists: path => stat(at(path)).then(() => true, () => false),
    mkdir: async (path) => { await mkdir(at(path), { recursive: true }) },
  }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'made-up-vault-'))
  fs = folderFs()
  resetVaultFSInstance()
  setVaultFSInstance(fs)
})
afterEach(async () => {
  resetVaultFSInstance()
  await rm(root, { recursive: true, force: true })
})

describe('reading a file anywhere in the vault', () => {
  it('gives the text, and null only when there is no such file', async () => {
    await put('projects/garden.md', 'Peas\n')
    expect(await readTabVaultTextOrch('projects/garden.md')).toBe('Peas\n')
    expect(await readTabVaultTextOrch('projects/none.md')).toBeNull()
    expect(await readTabVaultTextOrch('no-folder/none.md')).toBeNull()
  })

  it('throws when the file is there and cannot be read, instead of calling it missing', async () => {
    await put('projects/garden.md', 'Peas\n')
    fs.read = () => Promise.reject(new Error('ETIMEDOUT: connection timed out, read'))
    await expect(readTabVaultTextOrch('projects/garden.md')).rejects.toThrow(/there but could not be read/)
  })

  it('says so when iCloud has not brought the file down', async () => {
    await put('projects/.garden.md.icloud', '')
    await put('.top.md.icloud', '')
    await expect(readTabVaultTextOrch('projects/garden.md')).rejects.toThrow(/iCloud/)
    await expect(readTabVaultTextOrch('top.md')).rejects.toThrow(/iCloud/)
  })

  it.each(['../out.md', '/etc/hosts', '.git/config', 'a/.obsidian/app.json', '.thinking-space/x.json', 'a\\b.md', ''])('refuses %j', async (path) => {
    await expect(readTabVaultTextOrch(path)).rejects.toThrow(/inside the vault/)
    await expect(writeTabVaultTextOrch(TAB, path, 'x', { was: null })).rejects.toThrow(/inside the vault/)
  })

  it('takes a note apart, with days as text', async () => {
    const text = '---\ntitle: Peas\nsown: 2026-03-01\nwatered: [2026-03-02]\n---\n\nUnder the wall.\n'
    await put('peas.md', text)
    const note = await readTabVaultNoteOrch('peas.md')
    expect(note).toEqual({ fields: { title: 'Peas', sown: '2026-03-01', watered: ['2026-03-02'] }, body: 'Under the wall.\n', text })
    await put('plain.md', 'No fields.\n')
    expect(await readTabVaultNoteOrch('plain.md')).toMatchObject({ fields: {}, body: 'No fields.\n' })
    expect(await readTabVaultNoteOrch('none.md')).toBeNull()
  })

  it('names the note whose fields cannot be made out', async () => {
    await put('bad.md', '---\ntitle: [Peas\n---\n')
    await expect(readTabVaultNoteOrch('bad.md')).rejects.toThrow(/"bad\.md" could not be made out/)
  })
})

describe('listing a folder anywhere in the vault', () => {
  beforeEach(async () => {
    await put('garden/peas.md', 'Peas')
    await put('garden/log.csv', 'day\n')
    await put('garden/beds/north.MD', 'North')
    await put('garden/.hidden.md', 'x')
    await put('garden/.git/config.md', 'x')
  })

  it('gives each file with its size and when it changed', async () => {
    await utimes(join(root, 'garden/peas.md'), new Date('2026-03-01T10:00:00Z'), new Date('2026-03-01T10:00:00Z'))
    expect((await listTabVaultFilesOrch('garden')).map(file => file.path)).toEqual(['garden/log.csv', 'garden/peas.md'])
    expect((await listTabVaultFilesOrch('garden'))[1]).toEqual({ path: 'garden/peas.md', name: 'peas.md', size: 4, modified: '2026-03-01T10:00:00.000Z' })
  })

  it('goes into the folders inside it when asked, for the kinds asked for, and never into hidden ones', async () => {
    const paths = async (folder: string, extensions?: string[]) => (await listTabVaultFilesOrch(folder, { deep: true, extensions })).map(file => file.path)
    expect(await paths('garden', ['md'])).toEqual(['garden/beds/north.MD', 'garden/peas.md'])
    expect(await paths('', ['.csv'])).toEqual(['garden/log.csv'])
  })

  it('has none for a folder that is not there, and throws for one that cannot be read', async () => {
    expect(await listTabVaultFilesOrch('nowhere')).toEqual([])
    const list = fs.list
    fs.list = path => (path === 'garden/beds' ? Promise.reject(new Error('EACCES: permission denied, scandir')) : list(path))
    await expect(listTabVaultFilesOrch('garden', { deep: true })).rejects.toThrow(/"garden\/beds" could not be read/)
  })

  it('throws on the phone for a folder it could not reach, which lists as empty there', async () => {
    fs.list = async () => ({ files: [], folders: [] })
    fs.isMissing = () => Promise.reject(new Error('the folder did not answer'))
    await expect(listTabVaultFilesOrch('garden')).rejects.toThrow('The folder "garden" could not be read: the folder did not answer')
    fs.isMissing = async () => false
    expect(await listTabVaultFilesOrch('garden')).toEqual([])
  })
})

describe('writing a file anywhere in the vault', () => {
  it('saves over what was read, makes a new file with its folder, and says the tab changed', async () => {
    const heard: string[] = []
    const stop = onTabDataChangedOrch(tab => heard.push(tab))
    await put('garden/peas.md', 'Peas\n')
    await writeTabVaultTextOrch(TAB, 'garden/peas.md', 'Peas, sown\n', { was: 'Peas\n' })
    await writeTabVaultTextOrch(TAB, 'new/folder/beans.md', 'Beans\n', { was: null })
    stop()
    expect(await onDisk('garden/peas.md')).toBe('Peas, sown\n')
    expect(await onDisk('new/folder/beans.md')).toBe('Beans\n')
    expect(heard).toEqual([TAB, TAB])
  })

  it('leaves a file that changed meanwhile as it is, and hands over what it says now', async () => {
    await put('garden/peas.md', 'Changed on the phone\n')
    const error = await writeTabVaultTextOrch(TAB, 'garden/peas.md', 'Mine\n', { was: 'Peas\n' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(TabVaultFileChangedBlock)
    expect(error).toMatchObject({ path: 'garden/peas.md', now: 'Changed on the phone\n' })
    expect(await onDisk('garden/peas.md')).toBe('Changed on the phone\n')
  })

  it('does not write over a file it thought was new, nor bring back one that is gone', async () => {
    await put('garden/peas.md', 'Peas\n')
    await expect(writeTabVaultTextOrch(TAB, 'garden/peas.md', 'Mine\n', { was: null })).rejects.toMatchObject({ now: 'Peas\n' })
    await expect(writeTabVaultTextOrch(TAB, 'garden/gone.md', 'Mine\n', { was: 'Old\n' })).rejects.toMatchObject({ now: null })
    await expect(stat(join(root, 'garden/gone.md'))).rejects.toThrow()
  })

  it('writes nothing when the file cannot be read', async () => {
    await put('garden/peas.md', 'Peas\n')
    fs.read = () => Promise.reject(new Error('ETIMEDOUT: connection timed out, read'))
    fs.write = vi.fn()
    await expect(writeTabVaultTextOrch(TAB, 'garden/peas.md', 'Mine\n', { was: null })).rejects.toThrow(/could not be read/)
    expect(fs.write).not.toHaveBeenCalled()
  })

  it('must be told what was read, and does not write back a file that is not text', async () => {
    await put('garden/peas.md', 'Peas\n')
    await expect(writeTabVaultTextOrch(TAB, 'garden/peas.md', 'Mine\n', {} as { was: null })).rejects.toThrow(/Say what/)
    await writeFile(join(root, 'photo.txt'), Buffer.from([0xff, 0xfe, 0x41]))
    const was = await readTabVaultTextOrch('photo.txt')
    await expect(writeTabVaultTextOrch(TAB, 'photo.txt', `${was}!`, { was })).rejects.toThrow(/not a plain text file/)
    expect((await readFile(join(root, 'photo.txt'))).length).toBe(3)
  })

  it('leaves the folders the person gave each tab to Settings', async () => {
    await expect(writeTabVaultTextOrch(TAB, 'personal-tabs/_granted/garden.json', '[]', { was: null })).rejects.toThrow(/Only Settings/)
  })

  it('lets one of two writes made at once through, and waits for the kit\'s other writers', async () => {
    await put('garden/peas.md', 'Peas\n')
    const both = await Promise.allSettled(['One\n', 'Two\n'].map(text => writeTabVaultTextOrch(TAB, 'garden/peas.md', text, { was: 'Peas\n' })))
    expect(both.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(await onDisk('garden/peas.md')).toBe('One\n')

    const log = defineTabLogOrch({ tab: TAB, name: 'water', columns: { day: tabField.date(), litres: tabField.number() } })
    await appendTabLogRowOrch(log, { day: '2026-03-01', litres: 2 })
    const was = await readTabVaultTextOrch(log.path)
    const append = appendTabLogRowOrch(log, { day: '2026-03-02', litres: 3 })
    await expect(writeTabVaultTextOrch(TAB, log.path, 'mine', { was })).rejects.toBeInstanceOf(TabVaultFileChangedBlock)
    await append
    expect(await onDisk(log.path)).toContain('2026-03-02')
  })

  it('changes a file as it is then, so that two rows added at once are both kept, and says so', async () => {
    const heard: string[] = []
    const stop = onTabDataChangedOrch(tab => heard.push(tab))
    const add = (row: string) => changeTabVaultTextOrch(TAB, 'garden/new/harvest.csv', now => `${now ?? 'crop\n'}${row}\n`)
    await Promise.all([add('peas'), add('beans')])
    await changeTabVaultTextOrch(TAB, 'garden/new/harvest.csv', () => null)
    stop()
    expect(await onDisk('garden/new/harvest.csv')).toBe('crop\npeas\nbeans\n')
    expect(heard).toEqual([TAB, TAB])
  })

  it('changes nothing it may not write, or cannot read as text', async () => {
    await expect(changeTabVaultTextOrch(TAB, 'personal-tabs/_granted/garden.json', () => '[]')).rejects.toThrow(/Only Settings/)
    await writeFile(join(root, 'photo.txt'), Buffer.from([0xff, 0xfe, 0x41]))
    await expect(changeTabVaultTextOrch(TAB, 'photo.txt', now => `${now}!`)).rejects.toThrow(/not a plain text file/)
    expect((await readFile(join(root, 'photo.txt'))).length).toBe(3)
  })
})
