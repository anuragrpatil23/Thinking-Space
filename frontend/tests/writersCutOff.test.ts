// @vitest-environment jsdom
// Every file the app writes, cut off at every step: what is read after is the old file or
// the new one, never neither and never half. And one that cannot be read for a moment is
// never taken for an empty one. docs/contracts/DURABILITY.md.
//
// A new store is one line in `stores`.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const disk = await vi.hoisted(async () => {
  const real = await vi.importActual<typeof import('node:fs')>('node:fs')
  const { tmpdir } = await vi.importActual<typeof import('node:os')>('node:os')
  const { createPowerCutBlock } = await import('./helpers/powerCutBlock')
  // Some blocks take the home folder once, when they are loaded
  const home = real.realpathSync(real.mkdtempSync(`${tmpdir()}/cut-off-`))
  process.env.HOME = home
  process.env.THINKING_SPACE_USERDATA = `${home}/app`
  return { home, ...createPowerCutBlock(real) }
})
vi.mock('fs', () => ({ ...disk.fs, default: disk.fs }))
vi.mock('fs/promises', () => ({ ...disk.promises, default: disk.promises }))
const electronMock = vi.hoisted(() => () => {
  const app = { getPath: (name: string) => (name === 'home' ? disk.home : `${disk.home}/app`), isPackaged: false }
  const ipcMain = { handle: () => undefined }
  const defaultSession = {}
  const BrowserWindow = { getAllWindows: () => [{ isDestroyed: () => false, webContents: { session: defaultSession } }] }
  const all = { app, ipcMain, BrowserWindow, session: { defaultSession }, safeStorage: {} }
  return { ...all, default: all }
})
// The main-process files resolve `electron` from electron/node_modules.
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron', electronMock)
vi.mock('@/services/orchestrators/feedFolderOrch', () => ({ feedFolderOrch: async () => 'feed' }))

import { NodeVaultFS } from '../scripts/agent/nodeVaultFs'
import { appendLinesSyncBlock } from '../electron/src/lego_blocks/appendLinesBlock'
import { atomicWriteBytesBlock, atomicWriteFileBlock, atomicWriteFileSyncBlock } from '../electron/src/lego_blocks/atomicWriteBlock'
import { connectClaudeStatusLineBlock, disconnectClaudeStatusLineBlock } from '../electron/src/lego_blocks/claudeStatusLineConnectBlock'
import { engineVaultFileBlock } from '../electron/src/lego_blocks/engineVaultFileBlock'
import { createGithubSourceDiskStoreBlock } from '../electron/src/lego_blocks/githubSourceDiskStoreBlock'
import { writeIntelligenceCacheBlock } from '../electron/src/lego_blocks/intelligenceCacheStoreBlock'
import { readLinkedFoldersBlock, writeLinkedFoldersBlock } from '../electron/src/lego_blocks/linkedFoldersBlock'
import { writeLocalModelControlBlock } from '../electron/src/lego_blocks/localModelControlCoreBlock'
import { writeNativeAiRootsBlock } from '../electron/src/lego_blocks/nativeAiSessionsBlock'
import { writeNotificationsConfigBlock } from '../electron/src/lego_blocks/notificationsBlock'
import { writePersistedOpensourceAiBaseUrlBlock } from '../electron/src/lego_blocks/opensourceAiBaseUrlPersistenceBlock'
import { createProfileRegistryBlock } from '../electron/src/lego_blocks/profileRegistryCoreBlock'
import { writePersistedRegionFormatBlock } from '../electron/src/lego_blocks/regionFormatPersistenceBlock'
import { writeScheduleBlock } from '../electron/src/lego_blocks/scheduleStorageBlock'
import { writeSourceConfigBlock } from '../electron/src/lego_blocks/sourceConfigBlock'
import { writeThreadsSettingsBlock } from '../electron/src/lego_blocks/threadsSettingsCoreBlock'
import { writePersistedVaultRootBlock } from '../electron/src/lego_blocks/vaultRootPersistenceBlock'
import { writeVaultWritePrefFileBlock } from '../electron/src/lego_blocks/vaultWritePrefsCoreBlock'
// @ts-expect-error plain ES module script, no type declarations
import { writeJsonAtomic } from '../electron/resources/scheduler/schedulerStateBlock.mjs'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { appendManualSession } from '@/services/lego_blocks/integrations/manualSessionBlock'
import { addProjectBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { readReadingMarkFileBlock, writeReadingMarkFileBlock } from '@/services/lego_blocks/integrations/readingMarkStoreBlock'
import { appendReadingPaceBlock } from '@/services/lego_blocks/integrations/readingPaceStoreBlock'
import { createTodo } from '@/services/lego_blocks/integrations/todoScannerBlock'
import { emptyReadingMarkFileBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import { writeNotebookOrderBlock } from '@/services/lego_blocks/integrations/notebookOrderBlock'
import { setManagedVaultGitignorePrefixes } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'
import { addRssFeedGroupOrch } from '@/services/orchestrators/rssFeedOrch'
import { setNewThoughtQuickDestinationsPreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { addWebSiteOrch } from '@/services/orchestrators/webSiteOrch'

const app = (name: string) => `${disk.home}/app/${name}`
const own = (name: string) => `${disk.home}/.thinking-space/${name}`
const vault = (name: string) => `${disk.home}/vault/${name}`
const at = Date.parse('2026-01-05T10:00:00Z')

interface Store {
  file: string
  /** Writes `word` into the file. */
  write: (word: string) => unknown
  /** The file also keeps what was in it: a write that forgets the rest is a loss. */
  keeps?: true
  /** Throws when the text is not a whole file. JSON when left out. */
  whole?: (text: string) => void
}
const endsWell = (text: string) => { if (!text.endsWith('the end\n')) throw new Error('cut off') }
const lines = (text: string) => { for (const line of text.split('\n').filter(Boolean)) JSON.parse(line) }
const statusLine = { settingsPath: `${disk.home}/.claude/settings.json`, stateDir: own(''), scriptPath: '/app/claude-statusline.sh' }
const profiles = createProfileRegistryBlock({ file: () => app('state/profiles.json'), defaultName: () => 'Main', defaultRoot: () => null })

const stores: Record<string, Store> = {
  'a note': { file: vault('note.md'), write: word => atomicWriteFileBlock(vault('note.md'), `${word}\nthe end\n`), whole: endsWell },
  'a picture': { file: vault('a.png'), write: word => atomicWriteBytesBlock(vault('a.png'), Buffer.from(`${word}\nthe end\n`)), whole: endsWell },
  'a small file, without waiting': { file: vault('b.txt'), write: word => atomicWriteFileSyncBlock(vault('b.txt'), `${word}\nthe end\n`), whole: endsWell },
  'a file by an engine': { file: vault('plan.xlsx'), write: word => engineVaultFileBlock('plan.xlsx').write(Buffer.from(`${word}\nthe end\n`)), whole: endsWell },
  'a note by thinkspc': { file: vault('note.md'), write: word => new NodeVaultFS(vault('')).write('note.md', `${word}\nthe end\n`), whole: endsWell },
  'a file by thinkspc': { file: vault('a.pdf'), write: word => new NodeVaultFS(vault('')).writeBytes('a.pdf', Buffer.from(`${word}\nthe end\n`)), whole: endsWell },
  'which vault': { file: app('state/vault-root.json'), write: word => writePersistedVaultRootBlock(`/${word}`) },
  'the profiles': { file: app('state/profiles.json'), write: word => profiles.create({ name: word, vaultRoot: `/${word}` }), keeps: true },
  'what may be written in a vault': { file: app('state/prefs.json'), write: word => writeVaultWritePrefFileBlock(app('state/prefs.json'), `/${word}`, { writeAiRaw: true }), keeps: true },
  'the linked folders': { file: app('linked.json'), write: async word => writeLinkedFoldersBlock(app('linked.json'), [...await readLinkedFoldersBlock(app('linked.json')), { id: word, path: `/${word}`, kind: 'code' }]), keeps: true },
  'where notices go': { file: app('state/notifications.json'), write: word => writeNotificationsConfigBlock({ ntfy: (word === 'old' ? { topic: 'old' } : { server: 'new' }) as never }), keeps: true },
  'the source folder': { file: app('state/source-config.json'), write: word => writeSourceConfigBlock(word === 'old' ? { sourcePath: '/old' } : { vitePort: 5999, mode: 'live-source' }), keeps: true },
  'where sessions are read': { file: app('state/ai-session-roots.json'), write: word => writeNativeAiRootsBlock(word === 'old' ? { claude: '/old' } : { codex: '/new' }), keeps: true },
  'a schedule': { file: app('state/schedules/a.json'), write: word => writeScheduleBlock({ key: 'a', label: 'com.a', title: word, enabled: true, execution: { kind: 'shell', command: 'true', args: [] }, schedule: { kind: 'interval', seconds: 60 }, managedBy: 'external' } as never) },
  'the region': { file: app('state/region-format.json'), write: word => writePersistedRegionFormatBlock(word === 'old' ? 'en-GB' : 'en-IN') },
  'the AI address': { file: app('state/opensource-ai-base-url.json'), write: word => writePersistedOpensourceAiBaseUrlBlock(`https://${word}`) },
  'the Threads settings': { file: own('threads.json'), write: word => writeThreadsSettingsBlock({ repo: `a/${word}`, person: '', keepOff: null, botFolder: '/b' }, disk.home) },
  'the local model': { file: own('local-model.json'), write: word => writeLocalModelControlBlock({ mode: word === 'old' ? 'off' : 'auto', giveWayWhenBusy: true }, disk.home) },
  'the scheduler’s memory': { file: own('scheduler/state.json'), write: word => writeJsonAtomic(own('scheduler/state.json'), { word }) },
  'an AI answer kept': { file: own('intelligence-cache/t/k.json'), write: word => writeIntelligenceCacheBlock({ taskId: 't', cacheKey: 'k', providerId: 'p', model: 'm', generatedAt: '', valueJson: word }) },
  'a repository’s files kept': { file: app('github/trees/github~a~b.json'), write: word => createGithubSourceDiskStoreBlock(app('github')).putTree({ id: 'github~a~b', files: [word] } as never) },
  'Claude Code’s own settings': {
    file: statusLine.settingsPath, keeps: true,
    write: word => (word === 'old'
      ? atomicWriteFileSyncBlock(statusLine.settingsPath, '{"theme":"old"}')
      : connectClaudeStatusLineBlock(statusLine).ok || Promise.reject(new Error('refused'))),
  },
  'Claude Code’s own settings, put back': {
    file: statusLine.settingsPath, keeps: true,
    write: word => (word === 'old'
      ? atomicWriteFileSyncBlock(statusLine.settingsPath, '{"theme":"old","statusLine":{"type":"command","command":"\\"/app/claude-statusline.sh\\""}}')
      : disconnectClaudeStatusLineBlock(statusLine).ok || Promise.reject(new Error('refused'))),
  },
  // Stores in the vault, on the real disk through the command line's own way in
  'the projects': { file: vault('.thinking-space/projects.json'), write: word => addProjectBlock({ name: word }), keeps: true },
  'the feeds': { file: vault('.thinking-space/preferences/rss-feeds.json'), write: word => addRssFeedGroupOrch(word), keeps: true },
  'the web sites': { file: vault('.thinking-space/preferences/web-sites.json'), write: word => addWebSiteOrch(word, 'https://example.com', null), keeps: true },
  'the look of the app': { file: vault('.thinking-space/preferences/ui.json'), write: word => setNewThoughtQuickDestinationsPreferenceOrch([{ id: word, label: word, pathSegments: [word] }]) },
  'the to-dos of a day': { file: vault('todos/2026-01-05.md'), write: word => createTodo(new NodeVaultFS(vault('')), 'todos', '2026-01-05', [word]), keeps: true, whole: text => { if (!/- \[ \] \w+\n$/.test(text)) throw new Error('cut off') } },
  'sessions entered by hand': { file: vault('ai-activity/manual-sessions.jsonl'), write: word => appendManualSession(new NodeVaultFS(vault('')), { key: word, project: 'p', topic: 't', startMs: at, endMs: at + 1000, recordedAt: at } as never), keeps: true, whole: lines },
  'the reading pace': { file: vault('reading/pace/2026-01-05.aaaaaa.jsonl'), write: word => appendReadingPaceBlock({ kind: 'baseline', key: word, startMs: at, endMs: at + 1000, filePath: 'a.md' } as never), keeps: true, whole: lines },
  'the highlights of a book': {
    file: vault('reading/highlights/pdf-a/aaaaaa.json'), keeps: true,
    write: async (word) => {
      const fs = new NodeVaultFS(vault(''))
      const file = await readReadingMarkFileBlock(fs, 'pdf-a', 'aaaaaa', 'text') ?? emptyReadingMarkFileBlock({ id: 'pdf-a', kind: 'pdf', path: 'a.pdf' })
      file.marks[word] = { kind: 'text', at, upd: at, quote: word, loc: { page: 1 }, color: 'yellow', del: 0 }
      await writeReadingMarkFileBlock(fs, 'pdf-a', 'aaaaaa', 'text', file)
    },
  },
  'the order of a folder': { file: vault('.notebook.yaml'), write: word => writeNotebookOrderBlock('', [`${word}.png`, 'the end']), keeps: true, whole: endsWell },
  'the person’s .gitignore': {
    file: vault('.gitignore'), keeps: true,
    write: word => (word === 'old' ? new NodeVaultFS(vault('')).write('.gitignore', 'old\n') : setManagedVaultGitignorePrefixes(['new'])),
    whole: text => { if (text !== 'old\n' && !text.endsWith('exclusions\n')) throw new Error('cut off') },
  },
}

beforeEach(() => {
  for (const name of ['app', '.thinking-space', 'vault', '.claude']) {
    rmSync(`${disk.home}/${name}`, { recursive: true, force: true })
    mkdirSync(`${disk.home}/${name}`, { recursive: true })
  }
  localStorage.clear()
  localStorage.setItem('ltm-reading-install-id', 'aaaaaa')
  writePersistedVaultRootBlock(vault(''))
  resetVaultFSInstance()
  setVaultFSInstance(new NodeVaultFS(vault('')))
})
afterAll(() => rmSync(disk.home, { recursive: true, force: true }))

describe.each(Object.entries(stores))('%s', (_name, { file, write, keeps, whole = text => { JSON.parse(text) } }) => {
  const again = async () => {
    rmSync(file, { force: true })
    await write('old')
    return readFileSync(file, 'utf-8')
  }

  it('is the old file or the new one, wherever the write is cut off', async () => {
    await again()
    const steps = await disk.cutAt(Infinity, () => write('new'))
    const written = readFileSync(file, 'utf-8')
    expect(steps, 'nothing was written').toBeGreaterThan(0)
    for (let nth = 1; nth <= steps + 1; nth += 1) {
      const before = await again()
      expect(written).not.toBe(before)
      await disk.cutAt(nth, () => write('new'))
      const after = readFileSync(file, 'utf-8')
      expect(() => whole(after), `cut at step ${nth} of ${steps}: ${JSON.stringify(after.slice(0, 80))}`).not.toThrow()
      if (after !== before && keeps) expect(after, `cut at step ${nth} of ${steps}`).toContain('old')
    }
  })

  if (keeps) it('is left as it is while it cannot be read', async () => {
    const before = await again()
    await disk.whileUnreadable(file, () => write('new'))
    expect(readFileSync(file, 'utf-8')).toBe(before)
  })
})

it('an engine that keeps a copy has the old file whole, in its place or beside it, wherever the write is cut off', async () => {
  const [file, copies] = [vault('plan.xlsx'), vault('backups')]
  const write = (word: string) => engineVaultFileBlock('plan.xlsx').write(Buffer.from(`${word}\nthe end\n`), { keepCopy: true })
  const again = async () => { for (const each of [file, copies]) rmSync(each, { recursive: true, force: true }); await write('old') }
  await again()
  const steps = await disk.cutAt(Infinity, () => write('new'))
  for (let nth = 1; nth <= steps + 1; nth += 1) {
    await again()
    await disk.cutAt(nth, () => write('new'))
    const now = readFileSync(file, 'utf-8')
    const kept = existsSync(copies) ? readdirSync(copies).filter(name => !name.startsWith('.')).map(name => readFileSync(`${copies}/${name}`, 'utf-8')) : []
    for (const copy of kept) expect(copy, `cut at step ${nth} of ${steps}`).toBe('old\nthe end\n')
    if (now !== 'old\nthe end\n') expect([now, kept.length], `cut at step ${nth} of ${steps}`).toEqual(['new\nthe end\n', 1])
  }
})

// A log is only added to: a cut can cost the line it cut, and nothing else.
it('a log cut off while a line is added keeps the lines before and after', async () => {
  const file = own('usage/2026-01.jsonl')
  appendLinesSyncBlock(file, ['{"n":1}'])
  await disk.cutAt(1, () => appendLinesSyncBlock(file, ['{"n":2}']))
  expect(readFileSync(file, 'utf-8')).toMatch(/^\{"n":1\}\n.+[^\n]$/)
  appendLinesSyncBlock(file, ['{"n":3}', '{"n":4}'])
  expect(readFileSync(file, 'utf-8').split('\n').filter(line => /^\{"n":\d\}$/.test(line))).toEqual(['{"n":1}', '{"n":3}', '{"n":4}'])
})

it('a new file is never made over one that cannot be told to be missing', async () => {
  const fs = new NodeVaultFS(vault(''))
  await fs.create('new.md', 'first')
  await expect(fs.create('new.md', 'second')).rejects.toThrow('already exists')
  fs.exists = async () => false // what a folder that cannot be asked just now answers
  await expect(fs.create('new.md', 'third')).rejects.toThrow('already exists')
  expect(readFileSync(vault('new.md'), 'utf-8')).toBe('first')
})

it('the command line writes inside the vault and nowhere else', async () => {
  const fs = new NodeVaultFS(vault(''))
  await fs.write('..notes.md', 'in')
  expect(readFileSync(vault('..notes.md'), 'utf-8')).toBe('in')
  for (const path of ['..', '../notes.md', 'a/../../notes.md', '/etc/notes.md']) await expect(fs.write(path, 'out')).rejects.toThrow('traversal')
})
