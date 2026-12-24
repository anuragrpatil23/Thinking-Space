// The files the app's secrets are kept in. What must never happen: one that cannot be read, or
// not be unlocked, is taken for empty, and the next save ends every key in it (docs/contracts/SECURITY.md).

import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mac = vi.hoisted(() => ({ userData: '', available: true, broken: false }))
const electronMock = vi.hoisted(() => () => ({
  app: { getPath: () => mac.userData },
  safeStorage: {
    isEncryptionAvailable: () => mac.available,
    encryptString: (text: string) => Buffer.from(text).map(byte => byte ^ 0x5a),
    decryptString: (bytes: Buffer) => {
      const text = Buffer.from(bytes.map(byte => byte ^ 0x5a)).toString()
      if (mac.broken) throw new Error(`cannot decrypt ${text}`)
      return text
    },
  },
  BrowserWindow: class {}, session: {}, net: {}, ipcMain: { handle: () => undefined },
}))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)

import { aiKeysStoreForBlock } from '../electron/src/lego_blocks/aiKeysStoreBlock'
import { createEngineToolsBlock } from '../electron/src/lego_blocks/engineToolsBlock'
import { readGithubTokenBlock, saveGithubTokenBlock } from '../electron/src/lego_blocks/githubTokenStoreBlock'
import { forgetTabMailLoginBlock, readTabMailLoginBlock, saveTabMailLoginBlock } from '../electron/src/lego_blocks/tabMailLoginStoreBlock'
import { documentPasswordsForReaderBlock, removeDocumentPasswordBlock, saveDocumentPasswordBlock } from '../electron/src/lego_blocks/tabDocumentPasswordStoreBlock'
import { clearTabSecretBlock, readTabSecretStatusBlock, saveTabSecretBlock } from '../electron/src/lego_blocks/tabSecretStoreBlock'

const OLD = 'old-secret-0123456789abcdef'
const NEW = 'new-secret-0123456789abcdef'
const engine = () => createEngineToolsBlock({ id: 'f9', asks: false } as never, {} as never).secureStore<{ pin: string }>('library')
const login = (password: string) => ({ host: 'imap.example.com', address: 'ada@example.com', password })

interface Store {
  file: string
  /** What the code before 2026-12-24 put in the file, with OLD in it. */
  before: unknown
  /** The old secret, by the way the app reads it; null when it is not there. */
  readOld: () => Promise<unknown>
  saveNew: () => Promise<unknown>
  /** One file for one secret: a new one takes the old one's place. */
  one?: true
}
const stores: Record<string, Store> = {
  'a tab’s keys': {
    file: 'tab-secrets.v1.json', before: { secrets: { 'one/key': { value: OLD, host: 'api.example.com', updatedAt: '2026-12-01' } } },
    readOld: async () => (await readTabSecretStatusBlock('one', 'key')).saved || null, saveNew: () => saveTabSecretBlock('two', 'key', NEW, 'api.example.com'),
  },
  'a tab’s mail login': {
    file: 'tab-mail-logins.v1.json', before: { logins: { one: login(OLD) } },
    readOld: () => readTabMailLoginBlock('one'), saveNew: () => saveTabMailLoginBlock('two', login(NEW)),
  },
  'a tab’s document passwords': {
    file: 'tab-document-passwords.v1.json', before: { tabs: { one: { Bank: { value: OLD, updatedAt: '2026-12-01' } } } },
    readOld: async () => (await documentPasswordsForReaderBlock('one'))[0]?.value ?? null, saveNew: () => saveDocumentPasswordBlock('two', 'Bank', NEW),
  },
  'the GitHub token': {
    file: 'github-source.v1.json', before: { token: OLD, updatedAt: '2026-12-01' }, one: true,
    readOld: readGithubTokenBlock, saveNew: () => saveGithubTokenBlock(NEW),
  },
  'an engine’s login': { file: 'library.v1.json', before: { pin: OLD }, one: true, readOld: () => engine().read(), saveNew: () => engine().write({ pin: NEW }) },
  'the AI keys': {
    file: 'ai-credentials.v1.json', before: { keys: { claude: { apiKey: OLD } }, updatedAt: '2026-12-01' }, one: true,
    readOld: () => aiKeysStoreForBlock('default').read(), saveNew: () => aiKeysStoreForBlock('default').write({ claude: { apiKey: NEW } } as never),
  },
}

const folder = () => join(mac.userData, 'secure-storage')
const locked = (value: unknown) => JSON.stringify({ version: 1, ciphertextBase64: Buffer.from(Buffer.from(JSON.stringify(value)).map(byte => byte ^ 0x5a)).toString('base64') })
const unlocked = (file: string) => Buffer.from(Buffer.from(JSON.parse(readFileSync(file, 'utf-8')).ciphertextBase64, 'base64').map(byte => byte ^ 0x5a)).toString()
const said: string[] = []

beforeEach(() => {
  mac.available = true
  mac.broken = false
  mac.userData = mkdtempSync(join(tmpdir(), 'encrypted-stores-'))
  mkdirSync(folder())
  said.length = 0
  for (const way of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, way).mockImplementation((...words) => { said.push(words.map(String).join(' ')) })
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(mac.userData, { recursive: true, force: true })
})

describe.each(Object.entries(stores))('%s', (_name, { file, before, readOld, saveNew, one }) => {
  const path = () => join(folder(), file)
  /** Says what went wrong, without the secret and with something to do. */
  const refuses = async (work: () => Promise<unknown>, words: RegExp) => {
    const error = await work().then(() => null, (reason: Error) => reason)
    expect(error?.message).toMatch(words)
    expect(error?.message).toMatch(/[Tt]ry again|enter them again/)
    expect(`${error?.message}\n${error?.stack}\n${said.join('\n')}`).not.toMatch(/(old|new)-secret/)
  }

  it('opens what the app saved before, and is empty only when there is no file', async () => {
    expect((await readOld()) ?? null).toBeNull()
    writeFileSync(path(), locked(before))
    expect((await readOld()) ?? null).not.toBeNull()
  })

  it('keeps the rest when one is saved, for this user only', async () => {
    writeFileSync(path(), locked(before), { mode: 0o644 })
    await saveNew()
    const text = unlocked(path())
    expect(text).toContain(NEW)
    if (!one) expect(text).toContain(OLD)
    expect(statSync(path()).mode & 0o777).toBe(0o600)
    expect(readdirSync(folder())).toEqual([file])
  })

  it('that cannot be read just now is an error, and nothing is written over it', async () => {
    writeFileSync(path(), locked(before))
    chmodSync(path(), 0)
    await refuses(readOld, /could not be read/)
    await refuses(saveNew, /could not be read/)
    chmodSync(path(), 0o600)
    expect(unlocked(path())).toContain(OLD)
    expect(readdirSync(folder())).toEqual([file])
  })

  it('that cannot be unlocked is an error, and is kept beside the new one', async () => {
    writeFileSync(path(), locked(before))
    mac.broken = true
    await refuses(readOld, /could not be unlocked/)
    expect(readdirSync(folder())).toEqual([file])
    await saveNew().catch(() => undefined) // some read back what they saved, which this key cannot
    mac.broken = false
    const [aside] = readdirSync(folder()).filter(name => name.startsWith(`${file}.unreadable-`))
    expect(unlocked(join(folder(), aside))).toContain(OLD)
    expect(unlocked(path())).toContain(NEW)
  })

  it('with no secure storage writes and moves nothing', async () => {
    writeFileSync(path(), locked(before))
    mac.available = false
    await refuses(saveNew, /Keychain/)
    expect(unlocked(path())).toContain(OLD)
    expect(readdirSync(folder())).toEqual([file])
  })

  it('is written through a link, not over it', async () => {
    const real = join(mac.userData, 'elsewhere.json')
    writeFileSync(path(), locked(before))
    renameSync(path(), real)
    symlinkSync(real, path())
    await saveNew()
    expect(lstatSync(path()).isSymbolicLink()).toBe(true)
    expect(unlocked(real)).toContain(NEW)
  })
})

it('two saved at once are both kept', async () => {
  await Promise.all([saveTabSecretBlock('one', 'key', OLD, 'api.example.com'), saveTabSecretBlock('two', 'key', NEW, 'api.example.com')])
  expect((await readTabSecretStatusBlock('one', 'key')).saved && (await readTabSecretStatusBlock('two', 'key')).saved).toBe(true)
})

it('taking one out leaves the others, and a file that cannot be unlocked as it is', async () => {
  await saveTabSecretBlock('one', 'key', OLD, 'api.example.com')
  await saveTabSecretBlock('two', 'key', NEW, 'api.example.com')
  await saveTabMailLoginBlock('one', login(OLD))
  mac.broken = true
  await expect(clearTabSecretBlock('one', 'key')).rejects.toThrow('could not be unlocked')
  await expect(forgetTabMailLoginBlock('one')).rejects.toThrow('could not be unlocked')
  mac.broken = false
  expect(readdirSync(folder()).sort()).toEqual(['tab-mail-logins.v1.json', 'tab-secrets.v1.json'])
  await clearTabSecretBlock('one', 'key')
  expect((await readTabSecretStatusBlock('one', 'key')).saved).toBe(false)
  expect((await readTabSecretStatusBlock('two', 'key')).saved).toBe(true)
})

it('a document password taken out leaves the other ones; one that is there is not saved over when only new ones are wanted', async () => {
  await saveDocumentPasswordBlock('one', 'Bank', OLD)
  await saveDocumentPasswordBlock('one', 'Broker', NEW)
  expect(await saveDocumentPasswordBlock('one', 'Bank', NEW, { onlyIfNew: true })).toBe(false)
  expect(await documentPasswordsForReaderBlock('one')).toEqual([{ label: 'Bank', value: OLD }, { label: 'Broker', value: NEW }])
  await removeDocumentPasswordBlock('one', 'Bank')
  expect(await documentPasswordsForReaderBlock('one')).toEqual([{ label: 'Broker', value: NEW }])
  await removeDocumentPasswordBlock('one', 'Broker')
  expect(JSON.parse(unlocked(join(folder(), 'tab-document-passwords.v1.json')))).toEqual({ tabs: {} })
})

it('AI keys that can be read after all are not set aside', async () => {
  const store = aiKeysStoreForBlock('default')
  await store.write({ claude: { apiKey: OLD } } as never)
  await expect(store.setAside!()).rejects.toThrow('Try again')
  expect(existsSync(join(folder(), 'ai-credentials.v1.json'))).toBe(true)
})
