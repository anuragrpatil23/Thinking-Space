// What a page may send as `expected` with vault:write and vault:writeBytesBase64, and what vault:stat says of a link:
// the real handlers, on a real folder.

import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { authorizeVaultRootBlock } from '../electron/src/lego_blocks/vaultPathGuardBlock'

const main = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>()
  const electronMock = () => ({
    app: { getPath: () => '/nowhere' },
    shell: {},
    ipcMain: { handle: (channel: string, handler: (...args: unknown[]) => Promise<unknown>) => { handlers.set(channel, handler) } },
  })
  return { handlers, electronMock }
})
vi.mock('electron', main.electronMock)
vi.mock('../electron/node_modules/electron', main.electronMock)

// Named by a variable: its types lead to setup.ts, which the tests' stricter settings do not cover.
const vaultFilesIpc: string = '../electron/src/lego_blocks/vaultFilesIpcBlock'
const { registerVaultFilesIpcBlock } = await import(/* @vite-ignore */ vaultFilesIpc)

let dir: string
beforeEach(async () => {
  dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'expected-'))
  await fsPromises.writeFile(path.join(dir, 'a.md'), 'old')
  authorizeVaultRootBlock(dir)
  registerVaultFilesIpcBlock({ getCustomURLScheme: () => 'x' })
})
afterEach(() => fsPromises.rm(dir, { recursive: true, force: true }))

describe.each([
  { channel: 'vault:write', sent: (text: string) => text },
  { channel: 'vault:writeBytesBase64', sent: (text: string) => Buffer.from(text).toString('base64') },
])('$channel', ({ channel, sent }) => {
  const write = (name: string, text: string, ...expected: unknown[]) => main.handlers.get(channel)!({}, dir, name, sent(text), ...expected)
  const read = (name: string) => fsPromises.readFile(path.join(dir, name), 'utf-8')

  it.each([['a number', 3], ['an object', { length: 3 }], ['bytes', new Uint8Array([111])], ['false', false]])('refuses %s, and writes nothing', async (_what, expected) => {
    await expect(write('a.md', 'new', expected)).rejects.toThrow('must be text, null or left out')
    await expect(write('b.md', 'new', expected)).rejects.toThrow('must be text, null or left out')
    expect(await read('a.md')).toBe('old')
    expect(await fsPromises.readdir(dir)).toEqual(['a.md'])
  })

  it('left out, it writes over whatever is there', async () => {
    await write('a.md', 'new')
    expect(await read('a.md')).toBe('new')
    await write('a.md', 'newer', undefined)
    expect(await read('a.md')).toBe('newer')
  })

  it('a text: only over exactly that', async () => {
    await expect(write('a.md', 'new', sent('another'))).rejects.toThrow('VAULT_FILE_CHANGED')
    expect(await read('a.md')).toBe('old')
    await write('a.md', 'new', sent('old'))
    expect(await read('a.md')).toBe('new')
  })

  it('null: only where no file is', async () => {
    await expect(write('a.md', 'new', null)).rejects.toThrow('VAULT_FILE_CHANGED')
    await write('b.md', 'new', null)
    expect([await read('a.md'), await read('b.md')]).toEqual(['old', 'new'])
  })
})

it('vault:stat says that a path is a link, and not where it leads', async () => {
  await fsPromises.mkdir(path.join(dir, 'real'))
  await fsPromises.symlink(path.join(dir, 'real'), path.join(dir, 'link'))
  await fsPromises.symlink(path.join(dir, 'a.md'), path.join(dir, 'link.md'))
  const stat = (name: string) => main.handlers.get('vault:stat')!({}, dir, name)
  expect(await stat('real')).toMatchObject({ isDirectory: true, isLink: false })
  expect(await stat('a.md')).toMatchObject({ isDirectory: false, isLink: false })
  expect(await stat('link')).toMatchObject({ isDirectory: true, isLink: true })
  expect(await stat('link.md')).toMatchObject({ isDirectory: false, isLink: true, size: 3 })
  expect(JSON.stringify(await stat('link'))).not.toContain('real')
})
