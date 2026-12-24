// The two engine tools that reach what is the person's: a file in the vault, and the engine's own
// tab's document passwords. Each test is one way they could be abused, by an argument that came from
// a hostile page, by a link or by a race (docs/contracts/security/network-and-programs.md, "Engines").
// A write cut off by the power: writersCutOff.test.ts.
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mac = vi.hoisted(() => {
  const defaultSession = { name: 'default' }
  const partitions = new Map<string, object>()
  const fromPartition = (name: string) => {
    if (!partitions.has(name)) partitions.set(name, { name })
    return partitions.get(name)!
  }
  return { userData: '', keychain: true, windows: [] as object[], defaultSession, fromPartition }
})
const electronMock = vi.hoisted(() => () => ({
  app: { getPath: () => mac.userData },
  safeStorage: {
    isEncryptionAvailable: () => mac.keychain,
    encryptString: (text: string) => Buffer.from(text).reverse(),
    decryptString: (bytes: Buffer) => Buffer.from(bytes).reverse().toString(),
  },
  session: { defaultSession: mac.defaultSession, fromPartition: mac.fromPartition },
  BrowserWindow: { getAllWindows: () => mac.windows.map(session => ({ isDestroyed: () => false, webContents: { session } })) },
}))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)
/** What happens between the check and the rename: called once, just before the next atomic write. */
const race = vi.hoisted(() => ({ before: null as null | ((target: string) => void) }))
vi.mock('../electron/src/lego_blocks/atomicWriteBlock', async (load) => {
  const real = await load<typeof import('../electron/src/lego_blocks/atomicWriteBlock')>()
  return { ...real, atomicWriteBytesBlock: async (...given: Parameters<typeof real.atomicWriteBytesBlock>) => {
    const now = race.before
    race.before = null
    now?.(given[0])
    return real.atomicWriteBytesBlock(...given)
  } }
})

import { createEngineToolsBlock } from '../electron/src/lego_blocks/engineToolsBlock'
import { createEnginesBlock } from '../electron/src/lego_blocks/enginesBlock'
import { saveDocumentPasswordBlock } from '../electron/src/lego_blocks/tabDocumentPasswordStoreBlock'
import { authorizeVaultRootBlock, resolveVaultChangeBlock } from '../electron/src/lego_blocks/vaultPathGuardBlock'
import { writePersistedVaultRootBlock } from '../electron/src/lego_blocks/vaultRootPersistenceBlock'

const entry = (id: string, asks = true) => ({ id, asks, label: id, does: 'x', why: 'y' })
const toolsOf = (id: string, asks = true) => createEngineToolsBlock(entry(id, asks), { codeFolders: async () => [], githubToken: async () => null })
const { vaultFile } = toolsOf('plants')
const bytes = (text: string) => new Uint8Array(Buffer.from(text))
const text = (data: Uint8Array) => Buffer.from(data).toString()

let tmp = ''
let vault = ''
const at = (rel: string) => join(vault, rel)
const put = (rel: string, words = 'old') => { fs.mkdirSync(join(at(rel), '..'), { recursive: true }); fs.writeFileSync(at(rel), words); return at(rel) }
const on = (rel: string) => fs.readFileSync(at(rel), 'utf-8')
/** Every file below a folder, with its words: what must not have changed. Not `readdir`'s own `recursive`,
 *  which sometimes ends Node itself at a link that goes in a circle. */
const all = (folder: string): string[][] => fs.readdirSync(folder, { withFileTypes: true }).flatMap((each) => {
  const full = join(folder, each.name)
  if (each.isDirectory()) return [[full], ...all(full)]
  return each.isFile() ? [[full, fs.readFileSync(full, 'utf-8')]] : [[full]]
})
/** Refused for reading and for writing, and nothing on the disk is other than it was. */
async function refuses(rel: unknown, words?: RegExp) {
  const before = all(tmp)
  for (const use of [() => vaultFile(rel as string).read(), () => vaultFile(rel as string).write(bytes('evil')), () => vaultFile(rel as string).write(bytes('evil'), { keepCopy: true })]) {
    const error = await (async () => use())().then(() => null, (reason: Error) => reason)
    expect(error, `not refused: ${String(JSON.stringify(rel)).slice(0, 60)}`).toBeInstanceOf(Error)
    if (words) expect(error!.message).toMatch(words)
    expect(error!.message, 'the message says where the vault is').not.toContain(tmp)
  }
  expect(all(tmp)).toEqual(before)
}
const profile = (id: string, vaultRoot: string) => {
  fs.writeFileSync(join(mac.userData, 'state/profiles.json'), JSON.stringify({ profiles: [{ id, name: id, vaultRoot }] }))
  authorizeVaultRootBlock(vaultRoot)
  return mac.fromPartition(`persist:profile-${id}`)
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'engine-vault-')))
  vault = join(tmp, 'vault')
  mac.userData = join(tmp, 'app')
  mac.keychain = true
  mac.windows = [mac.defaultSession]
  race.before = null
  for (const folder of ['vault', 'vault-evil', 'app', 'outside']) fs.mkdirSync(join(tmp, folder))
  fs.writeFileSync(join(tmp, 'outside/secret'), 'secret')
  writePersistedVaultRootBlock(vault)
})
afterEach(() => {
  vi.restoreAllMocks()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('a file in the vault', () => {
  it('is read and written whole, in a folder made for it', async () => {
    expect(await vaultFile('Money/plan.xlsx').write(bytes('one'))).toEqual({})
    expect(text(await vaultFile('Money/plan.xlsx').read())).toBe('one')
    put('été/a…b 👨‍👩‍👧.md', 'any name')
    expect(text(await vaultFile('été/a…b 👨‍👩‍👧.md').read())).toBe('any name')
    expect(fs.readdirSync(at('Money'))).toEqual(['plan.xlsx'])
  })

  it('says that one is missing only when it is', async () => {
    await expect(vaultFile('none.md').read()).rejects.toMatchObject({ code: 'ENOENT' })
    fs.chmodSync(put('shut.md'), 0)
    const error = await vaultFile('shut.md').read().catch((reason: unknown) => reason)
    expect(error).toMatchObject({ message: expect.stringMatching(/there but could not be read/) })
    expect((error as { code?: string }).code).not.toBe('ENOENT')
    fs.chmodSync(at('shut.md'), 0o600)
  })

  it('cannot be outside the vault, or be the vault', async () => {
    for (const rel of ['..', '../outside/secret', 'a/../../outside/secret', 'a/../b.md', './a.md', 'a//b.md', 'a/', '.', '', '/etc/hosts', `${tmp}/outside/secret`, at('a.md'), '../vault-evil/x', '~/x/..']) await refuses(rel)
  })

  it('cannot be what git, Claude Code or another program runs, in any spelling', async () => {
    for (const rel of ['.git/config', '.git/hooks/pre-commit', '.claude/settings.json', '.obsidian/plugins/a/main.js', '.thinking-space/x.json']) put(rel)
    put('sub/.mcp.json')
    const guarded = ['.git', '.git/config', '.GIT/config', '.Git/hooks/pre-commit', '.gIt/new', '．git/config', '.ｇｉｔ/config', 'sub/.git/config', '.mcp.json', 'sub/.MCP.json', '.claude', '.claude/settings.json', 'sub/.CLAUDE/Settings.Local.json']
    for (const rel of guarded) {
      expect(() => resolveVaultChangeBlock(vault, rel), rel).toThrow('another program runs')
      await refuses(rel)
    }
    // Held tighter than the vault's own handlers: nothing hidden, and no name that some disk takes for one of these
    for (const rel of ['.obsidian/plugins/a/main.js', '.thinking-space/x.json', '.g\u200cit/config', '\u200d.git/config', '\ufeff.git/config', '.git\u2060/config', '.git./config', '.git /config', '.git::$INDEX_ALLOCATION/config', 'a/.hidden']) await refuses(rel)
  })

  it('refuses every odd path, a thousand made-up ones too', async () => {
    for (const rel of ['a\0.md', '../\0', 'a\n.md', 'a\u007f.md', 'a\u0085.md', '\ud800.md', '..\\outside\\secret', 'a\\..\\..\\outside\\secret', '\\\\server\\share\\x', 'C:\\x', 'C:/x', 'c:x', 'a.md:stream', `${'a/'.repeat(5000)}x`, 'x'.repeat(1025), `${'../'.repeat(400)}etc/hosts`, 'dir./x', 'dir /x', undefined, null, 7, {}, ['a.md'], { toString: () => 'a.md' }]) await refuses(rel)
    await refuses('x'.repeat(300)) // longer than a name may be: the disk's own refusal
    // Pieces put together by a fixed rule. What is not refused must lead into the vault, to nothing hidden.
    const pieces = ['..', '.', '/', '\\', '.git', '.GIT', '．．', 'a', ' ', '\u200b', '\u202e', '%2e%2e', '\0', 'C:', '~', 'İ', '.claude', 'settings.json', '//']
    let seed = 7
    const next = (below: number) => { seed = (seed * 48271) % 2147483647; return seed % below }
    let taken = 0
    for (let nth = 0; nth < 1000; nth += 1) {
      const rel = Array.from({ length: 1 + next(6) }, () => pieces[next(pieces.length)]).join(next(2) ? '/' : '')
      try { vaultFile(rel) } catch { continue }
      taken += 1
      const full = resolveVaultChangeBlock(vault, rel)
      expect(full.startsWith(`${vault}/`), JSON.stringify(rel)).toBe(true)
      expect(rel.split('/').some(part => part.replace(/\p{Cf}/gu, '').normalize('NFKC').startsWith('.') || part === ''), JSON.stringify(rel)).toBe(false)
    }
    expect(taken).toBeGreaterThan(10)
  })

  it('is not reached through a link out of the vault, to a hidden place, or to nothing', async () => {
    put('.git/config')
    put('.obsidian/app.json')
    put('real/a.md', 'in the vault')
    const link = (to: string, name: string) => fs.symlinkSync(to, at(name))
    link(join(tmp, 'outside'), 'folder')
    link(join(tmp, 'outside/secret'), 'file.md')
    link('../outside', 'relative')
    link('folder', 'twice')
    link(at('.git'), 'innocent')
    link(at('.obsidian'), 'settings')
    link(join(tmp, 'outside/new'), 'nothing.md')
    link('loop', 'loop')
    link(vault, 'self')
    for (const rel of ['folder/secret', 'folder/new.md', 'folder/deep/new.md', 'file.md', 'relative/secret', 'twice/secret', 'innocent/config', 'innocent/hooks/x', 'settings/app.json', 'settings/new.js', 'nothing.md', 'nothing.md/x', 'loop', 'self']) await refuses(rel)
    // One that stays inside is followed, and stays a link
    link('real', 'inside')
    link('real/a.md', 'a-link.md')
    expect(text(await vaultFile('inside/a.md').read())).toBe('in the vault')
    await vaultFile('a-link.md').write(bytes('new'))
    expect([on('real/a.md'), fs.lstatSync(at('a-link.md')).isSymbolicLink()]).toEqual(['new', true])
  })

  it('works in a vault that is itself behind a link or below a hidden folder', async () => {
    const hidden = join(tmp, '.claude/worktrees/v')
    fs.mkdirSync(hidden, { recursive: true })
    fs.symlinkSync(hidden, join(tmp, 'by-link'))
    writePersistedVaultRootBlock(join(tmp, 'by-link'))
    await vaultFile('a/b.md').write(bytes('new'))
    expect(fs.readFileSync(join(hidden, 'a/b.md'), 'utf-8')).toBe('new')
  })

  it('is not read or written where a folder became a link after the path was asked for', async () => {
    put('Money/secret', 'mine')
    const file = vaultFile('Money/secret')
    fs.rmSync(at('Money'), { recursive: true })
    fs.symlinkSync(join(tmp, 'outside'), at('Money'))
    await expect(file.read()).rejects.toThrow('out of the vault')
    await expect(file.write(bytes('evil'))).rejects.toThrow('out of the vault')
    expect(fs.readFileSync(join(tmp, 'outside/secret'), 'utf-8')).toBe('secret')
  })

  it('is only ever a file: not a folder, nor a pipe that never answers', async () => {
    fs.mkdirSync(at('folder.md'))
    execFileSync('mkfifo', [at('pipe.md')])
    await refuses('folder.md', /not a file/)
    await refuses('pipe.md', /not a file/)
  })

  it('takes bytes and nothing else, and 200 MB at most both ways', async () => {
    for (const wrong of ['text', null, undefined, [1, 2], { byteLength: 1 }, new ArrayBuffer(2)]) await expect(vaultFile('a.md').write(wrong as never)).rejects.toThrow('bytes')
    const big = new Uint8Array(0)
    Object.defineProperty(big, 'byteLength', { value: 200 * 1024 * 1024 + 1 })
    await expect(vaultFile('a.md').write(big)).rejects.toThrow('200 MB')
    fs.truncateSync(put('big.md'), 200 * 1024 * 1024 + 1)
    await expect(vaultFile('big.md').read()).rejects.toThrow('200 MB')
    await expect(vaultFile('big.md').write(bytes('x'), { keepCopy: true })).rejects.toThrow('200 MB')
    expect([fs.statSync(at('big.md')).size, fs.readdirSync(vault)]).toEqual([200 * 1024 * 1024 + 1, ['big.md']])
  })
})

describe('the old file', () => {
  it('is kept in backups/ beside it, under a name nothing has', async () => {
    fs.chmodSync(put('Money/plan.xlsx', 'one'), 0o600)
    const kept: string[] = []
    for (const words of ['two', 'three', 'four']) kept.push((await vaultFile('Money/plan.xlsx').write(bytes(words), { keepCopy: true })).copy!)
    for (const copy of kept) expect(copy).toMatch(/^Money\/backups\/plan \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d( \d+)?\.xlsx$/)
    expect(kept.map(on)).toEqual(['one', 'two', 'three'])
    expect(on('Money/plan.xlsx')).toBe('four')
    expect(fs.statSync(at(kept[0])).mode & 0o777).toBe(0o600)
    expect(text(await vaultFile(kept[0]).read())).toBe('one')
    // Nothing there before: nothing to keep
    expect(await vaultFile('new.md').write(bytes('x'), { keepCopy: true })).toEqual({})
  })

  it('is kept for each of many writes at once', async () => {
    put('a.md', '0')
    const kept = await Promise.all(['1', '2', '3', '4'].map(words => vaultFile('a.md').write(bytes(words), { keepCopy: true })))
    expect(kept.map(({ copy }) => on(copy!))).toEqual(['0', '1', '2', '3'])
    expect(on('a.md')).toBe('4')
  })

  it('stays when its copy cannot be made, and is never copied out of the vault', async () => {
    put('a.md')
    fs.symlinkSync(join(tmp, 'outside'), at('backups'))
    await expect(vaultFile('a.md').write(bytes('new'), { keepCopy: true })).rejects.toThrow('out of the vault')
    expect([on('a.md'), fs.readdirSync(join(tmp, 'outside'))]).toEqual(['old', ['secret']])
    fs.rmSync(at('backups'))
    put('backups', 'a file in the way')
    await expect(vaultFile('a.md').write(bytes('new'), { keepCopy: true })).rejects.toThrow()
    expect(on('a.md')).toBe('old')
  })

  it('is not replaced when another program saved it while it was copied', async () => {
    put('a.md')
    race.before = () => put('a.md', 'saved by a spreadsheet')
    await expect(vaultFile('a.md').write(bytes('new'), { keepCopy: true })).rejects.toThrow('changed by something else')
    expect(on('a.md')).toBe('saved by a spreadsheet')
  })

  it('stays whole when the write fails, and the next write goes on', async () => {
    put('Money/a.md')
    race.before = () => fs.chmodSync(at('Money'), 0o500)
    const error = await vaultFile('Money/a.md').write(bytes('new')).catch((reason: Error) => reason) as Error
    fs.chmodSync(at('Money'), 0o700)
    expect(error.message).toMatch(/could not be written \(EACCES\)/)
    expect([on('Money/a.md'), fs.readdirSync(at('Money'))]).toEqual(['old', ['a.md']])
    await vaultFile('Money/a.md').write(bytes('new'))
    expect(on('Money/a.md')).toBe('new')
  })
})

describe('the vault', () => {
  it('must be open: no root, a page\'s own marker, no window, or a folder that is gone', async () => {
    put('a.md')
    for (const root of [null, 'browser-folder']) {
      writePersistedVaultRootBlock(root)
      expect(() => vaultFile('a.md')).toThrow('No vault is open')
    }
    writePersistedVaultRootBlock(vault)
    for (const windows of [[], [{ name: 'a hidden reader' }]]) {
      mac.windows = windows
      expect(() => vaultFile('a.md')).toThrow('No vault is open')
    }
    mac.windows = [mac.defaultSession]
    fs.renameSync(vault, join(tmp, 'taken-out'))
    await expect(vaultFile('a.md').write(bytes('new'))).rejects.toThrow('not there')
    expect(fs.existsSync(vault), 'the vault folder was made anew').toBe(false)
  })

  it('is worked out anew at every call, and never guessed between two', async () => {
    put('a.md', 'first')
    fs.writeFileSync(join(tmp, 'vault-evil/a.md'), 'second')
    const second = profile('two', join(tmp, 'vault-evil'))
    const first = mac.defaultSession
    const read = async () => text(await vaultFile('a.md').read())
    expect(await read()).toBe('first')
    mac.windows = [first, first]
    expect(await read()).toBe('first')
    mac.windows = [first, second]
    await expect(read()).rejects.toThrow('more than one profile')
    mac.windows = [second]
    expect(await read()).toBe('second')
    mac.windows = []
    await expect(read()).rejects.toThrow('No vault is open')
    mac.windows = [first]
    expect(await read()).toBe('first')
  })

  it('that was open when a file was asked for is not used once another is, also in the middle of a write', async () => {
    put('a.md', 'first')
    const other = join(tmp, 'vault-evil')
    const second = profile('two', other)
    const file = vaultFile('a.md')
    mac.windows = [second]
    await expect(file.read()).rejects.toThrow('Another vault')
    await expect(file.write(bytes('new'))).rejects.toThrow('Another vault')
    mac.windows = [mac.defaultSession]
    race.before = () => { mac.windows = [second] }
    await expect(file.write(bytes('new'), { keepCopy: true })).rejects.toThrow('Another vault')
    expect([on('a.md'), fs.readdirSync(other)]).toEqual(['first', []])
  })
})

describe('document passwords', () => {
  const SECRET = 'S3cret of plants'
  beforeEach(async () => {
    await saveDocumentPasswordBlock('plants', ' Bank – Ada ', SECRET)
    await saveDocumentPasswordBlock('plants', 'constructor', 'own')
    await saveDocumentPasswordBlock('money', 'Broker', 'S3cret of money')
  })

  it('are the engine\'s own tab\'s: labels, and the value of one', async () => {
    const mine = toolsOf('plants').documentPasswords()
    expect(await mine.labels()).toEqual(['Bank – Ada', 'constructor'])
    expect(await mine.valueOf('Bank – Ada')).toBe(SECRET)
    expect(await mine.valueOf('constructor')).toBe('own')
    expect(Object.keys(mine)).toEqual(['labels', 'valueOf'])
  })

  it('are never another tab\'s, whatever label or argument is made up', async () => {
    const mine = toolsOf('plants').documentPasswords as (...given: unknown[]) => ReturnType<ReturnType<typeof toolsOf>['documentPasswords']>
    for (const given of [[], ['money'], [{ id: 'money', asks: true }]]) {
      const { labels, valueOf } = mine.apply({ id: 'money', asks: true }, given)
      expect(await labels()).not.toContain('Broker')
      for (const label of ['Broker', 'money/Broker', '../money/Broker', 'money.Broker', 'money\0Broker', '__proto__', 'toString', '', ' ', '*', undefined, null, 7, {}, ['Bank – Ada'], { toString: () => 'Bank – Ada' }]) {
        expect(await valueOf(label as string), String(label)).toBeNull()
      }
    }
    for (const id of ['money-2', 'mone', 'constructor']) expect(await toolsOf(id).documentPasswords().labels()).toEqual([])
    for (const id of ['__proto__', '../money', 'MONEY', 'money ', '']) await expect(toolsOf(id).documentPasswords().labels()).rejects.toThrow('not valid')
  })

  it('are refused to an engine that is no tab\'s, also one with a tab\'s id', () => {
    for (const id of ['own', 'plants']) expect(() => toolsOf(id, false).documentPasswords()).toThrow('Only the engine of a personal tab')
  })

  it('are not reached before the person\'s yes, nor the vault', async () => {
    const tools = vi.fn(() => toolsOf('plants'))
    const load = vi.fn(() => ({ default: { start: (given: ReturnType<typeof toolsOf>) => ({ see: () => given.documentPasswords().valueOf('Bank – Ada') }) } }))
    const engines = createEnginesBlock({ entries: [entry('plants')], load, tools, agreed: {}, keepAgreed: () => undefined, ask: async () => true })
    await expect(engines.call('plants', 'see', null)).rejects.toThrow('not been allowed')
    expect([tools.mock.calls.length, load.mock.calls.length]).toEqual([0, 0])
    await engines.turnOn('plants')
    expect(await engines.call('plants', 'see', null)).toBe(SECRET)
  })

  it('are never logged or put in an error, and there are none without secure storage', async () => {
    const said: unknown[] = []
    for (const way of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, way).mockImplementation((...words) => { said.push(...words) })
    const mine = toolsOf('plants').documentPasswords()
    await mine.valueOf('Bank – Ada')
    const file = join(mac.userData, 'secure-storage/tab-document-passwords.v1.json')
    const kept = fs.readFileSync(file)
    fs.writeFileSync(file, JSON.stringify({ version: 1, ciphertextBase64: Buffer.from(`${SECRET} not json`).reverse().toString('base64') }))
    for (const use of [mine.labels, () => mine.valueOf('Bank – Ada')]) {
      const error = await use().then(() => null, (reason: Error) => reason)
      expect(error?.message).toMatch('could not be unlocked')
      expect(`${error?.message}${error?.stack}`).not.toContain('S3cret')
    }
    expect(said).toEqual([])
    fs.writeFileSync(file, kept)
    mac.keychain = false
    expect([await mine.labels(), await mine.valueOf('Bank – Ada')]).toEqual([[], null])
  })
})
