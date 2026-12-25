// @vitest-environment jsdom
// A file the app writes whole again keeps what this version does not understand, and nothing is
// written while the vault's own folder is gone. docs/contracts/DURABILITY.md.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const vault = vi.hoisted(() => ({ files: new Map<string, string>(), there: true, writes: 0, turn: 0 }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => {
  const gone = (path: string) => new Error(`Error invoking remote method 'vault:read': Error: ENOENT: no such file or directory, open '/vault/${path}'`)
  const fs = {
    read: async (path: string) => { const text = vault.there ? vault.files.get(path) : undefined; if (text === undefined) throw gone(path); return text },
    write: async (path: string, text: string) => { vault.writes += 1; vault.files.set(path, text) },
    stat: async (path: string) => { if (!vault.there || !vault.files.has(path)) throw gone(path); return { size: 1, mtime: 1, ctime: 1 } },
    exists: async (path: string) => vault.there && vault.files.has(path),
    list: async () => { if (!vault.there) throw gone(''); return { files: [], folders: [] } },
    mkdir: async () => undefined,
  }
  // Another object for every test: a yes about the folder holds for a second.
  let mine = { fs, turn: 0 }
  return { getVaultFS: () => { if (mine.turn !== vault.turn) mine = { fs: { ...fs }, turn: vault.turn }; return mine.fs } }
})
vi.mock('@/services/lego_blocks/units/vaultWritePrefsBlock', async (original) => ({ ...(await original<object>()), getVaultWriteAiActivityAnyEnabled: async () => true }))

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { addProjectBlock, readProjectsBlock, removeProjectBlock, updateProjectBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { addRssFeedOrch, removeRssFeedOrch } from '@/services/orchestrators/rssFeedOrch'
import { addWebSiteOrch } from '@/services/orchestrators/webSiteOrch'
import { setCanvasProjectBindingBlock } from '@/services/lego_blocks/integrations/canvasProjectBindingBlock'
import { homeCanvasStorage } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { savePersonalTabNameOrch } from '@/services/orchestrators/personalTabNamesOrch'
import { appendReadingReviewEventBlock } from '@/services/lego_blocks/integrations/readingReviewStoreBlock'
import { appendManualSession } from '@/services/lego_blocks/integrations/manualSessionBlock'
import { parseReadingMarkFileBlock, serializeReadingMarkFileBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import { setExplorerIconStylePreferenceOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'

const PROJECTS = '.thinking-space/projects.json'
const FEEDS = '.thinking-space/preferences/rss-feeds.json'
const SITES = '.thinking-space/preferences/web-sites.json'
const BINDINGS = '.thinking-space/canvas-bindings.json'
const UI = '.thinking-space/preferences/ui.json'
const put = (path: string, value: unknown) => vault.files.set(path, typeof value === 'string' ? value : JSON.stringify(value))
const now = (path: string) => JSON.parse(vault.files.get(path)!)

beforeEach(() => { vault.files.clear(); vault.there = true; vault.writes = 0; vault.turn += 1; localStorage.clear() })

describe('projects', () => {
  const plain = { uuid: 'b', key: 'garden', name: 'Garden', mission: 'Grow', description: '', roots: [], group: '', aliases: [], color: '', kind: '' }
  const later = { uuid: 'a', key: 'moon', name: 'Moon base', roots: ['Projects/Moon'], from: { later: [1, 2] } }

  it('keeps and shows a project without a mission, with its unknown fields, when another is saved', async () => {
    put(PROJECTS, { version: 3, projects: [later, plain], note: 'by hand' })
    expect((await readProjectsBlock()).map(project => project.name)).toEqual(['Moon base', 'Garden'])
    await updateProjectBlock('b', { mission: 'Grow more' })
    expect(now(PROJECTS)).toEqual({ version: 3, projects: [later, { ...plain, mission: 'Grow more' }], note: 'by hand' })
    await updateProjectBlock('a', { name: 'Moon' })
    expect(now(PROJECTS).projects[0]).toMatchObject({ ...later, name: 'Moon' })
  })
  it('keeps records it cannot show, and a removed project stays removed', async () => {
    const odd = [{ name: 'No id' }, 'only words']
    put(PROJECTS, { version: 3, projects: [plain, ...odd] })
    await addProjectBlock({ name: 'New' })
    expect(now(PROJECTS).projects.slice(-2)).toEqual(odd)
    await removeProjectBlock('b')
    expect(now(PROJECTS).projects.map((project: { name?: string }) => project.name)).toEqual(['New', 'No id', undefined])
  })
  it('does not bring back a former folder once the folders were changed', async () => {
    put(PROJECTS, { version: 2, projects: [{ id: 'a', name: 'Moon', mission: '', vaultPath: 'Moon' }] })
    await updateProjectBlock('a', { roots: [] })
    expect(await readProjectsBlock()).toMatchObject([{ uuid: 'a', roots: [] }])
    expect(now(PROJECTS).version).toBe(3)
  })
  it('writes nothing over a list that is not a list', async () => {
    put(PROJECTS, { version: 3, projects: { a: later } })
    expect(await addProjectBlock({ name: 'New' })).toBeNull()
    expect(vault.writes).toBe(0)
  })
})

describe('the other files written whole', () => {
  it('feeds: an unknown feed, field and setting stay, a removed feed goes', async () => {
    const known = { id: 'f1', url: 'https://a.example', title: 'A', later: 1 }
    const unknown = { id: 'f2', kind: 'from later' }
    put(FEEDS, { schemaVersion: 1, feeds: [known, unknown], groups: [{ id: 'g', label: 'later' }], sort: 'new' })
    const added = await addRssFeedOrch('https://b.example', 'B')
    expect(now(FEEDS)).toMatchObject({ sort: 'new', groups: [{ id: 'g', label: 'later' }] })
    expect(now(FEEDS).feeds).toEqual([known, added, unknown])
    await removeRssFeedOrch('f1')
    expect(now(FEEDS).feeds).toEqual([added, unknown])
  })
  it('feeds: writes nothing over what it cannot make out', async () => {
    put(FEEDS, { feeds: { f1: {} } })
    await expect(addRssFeedOrch('https://b.example')).rejects.toThrow('nothing was changed')
    expect(vault.writes).toBe(0)
  })
  it('web sites', async () => {
    const unknown = { id: 'w1', name: 'No address' }
    put(SITES, { bookmarks: [unknown], groups: [], later: true })
    await addWebSiteOrch('B', 'https://b.example', null)
    expect(now(SITES)).toMatchObject({ later: true, bookmarks: [{ name: 'B' }, unknown] })
  })
  it('which project a board shows, and never over a later version of the file', async () => {
    put(BINDINGS, { version: 1, bindings: { home: 'a', other: { id: 'x' } }, later: 1 })
    await setCanvasProjectBindingBlock('home', 'b')
    expect(now(BINDINGS)).toEqual({ version: 1, bindings: { home: 'b', other: { id: 'x' } }, later: 1 })
    put(BINDINGS, { version: 2, bindings: { home: 'a' } })
    await expect(setCanvasProjectBindingBlock('home', 'b')).rejects.toThrow()
    expect(now(BINDINGS)).toEqual({ version: 2, bindings: { home: 'a' } })
  })
  it('the home canvas', async () => {
    const tile = { id: 't1', type: 'from later', x: 1 }
    put('.thinking-space/home-canvas.json', { version: 1, tiles: [tile], later: 1 })
    const path = '.thinking-space/home-canvas.json'
    await homeCanvasStorage.write([...(await homeCanvasStorage.read())!, { id: 't2' } as never])
    expect(now(path)).toMatchObject({ later: 1, tiles: [tile, { id: 't2' }] })
  })
  it('the settings of the app, inside their lists too', async () => {
    const task = { id: 'n', does: 'from later' }
    put(UI, { explorerIconStyle: 'outline', schedulerTasks: [task] })
    await setExplorerIconStylePreferenceOrch('filled')
    expect(now(UI)).toMatchObject({ explorerIconStyle: 'filled', schedulerTasks: [task] })
  })
  it('the first form of the feeds file, a list of feeds, still opens', async () => {
    put(FEEDS, [{ id: 'f1', url: 'https://a.example', title: 'A' }, { id: 'f2', kind: 'from later' }])
    await addRssFeedOrch('https://b.example', 'B')
    expect(now(FEEDS).feeds.map((feed: { id: string }) => feed.id)).toEqual(['f1', expect.any(String), 'f2'])
  })
  it('a tab’s name', async () => {
    await savePersonalTabNameOrch('plants', { label: 'Plants', iconText: '' })
    const path = [...vault.files.keys()][0]
    put(path, { label: 'Plants', iconText: '', later: 1 })
    await savePersonalTabNameOrch('plants', { label: 'Garden', iconText: '' })
    expect(now(path)).toMatchObject({ label: 'Garden', later: 1 })
  })
  it('highlights: a mark of a kind it does not know', () => {
    const shape = { kind: 'shape', upd: 5, points: [1, 2] }
    const file = parseReadingMarkFileBlock(JSON.stringify({ v: 1, source: { id: 's', kind: 'pdf' }, marks: { a: { kind: 'text', upd: 1 }, z: shape } }))!
    expect(Object.keys(file.marks)).toEqual(['a'])
    expect(JSON.parse(serializeReadingMarkFileBlock(file)).marks.z).toEqual(shape)
  })
  it('logs of one line each: a line it cannot read', async () => {
    const event = { key: 'k', at: new Date(2026, 11, 24, 12).getTime(), grade: 'keep' as const }
    await appendReadingReviewEventBlock(getVaultFS(), 'abc123', event)
    const path = [...vault.files.keys()][0]
    put(path, '{"key":"half a li\n{"key":"later","at":1,"grade":"new"}\n')
    await appendReadingReviewEventBlock(getVaultFS(), 'abc123', event)
    expect(vault.files.get(path)).toBe(`{"key":"half a li\n{"key":"later","at":1,"grade":"new"}\n${JSON.stringify(event)}\n`)
    const log = 'ai-activity/manual-sessions.jsonl'
    put(log, '{"key":"half a li\n{"key":"a"}\n')
    expect(await appendManualSession(getVaultFS(), { key: 'b' } as never)).toBe(true)
    expect(vault.files.get(log)!.split('\n').filter(Boolean).sort()).toEqual(['{"key":"a"}', '{"key":"b"}', '{"key":"half a li'])
  })
})

describe('the vault’s folder is gone', () => {
  it('is an error, not "no such file"; with the folder there, a missing file is null', async () => {
    expect(await readIfThereBlock(getVaultFS(), 'a.md')).toBeNull()
    expect(await isCertainlyMissingBlock(getVaultFS(), 'a.md')).toBe(true)
    vault.there = false
    vault.turn += 1
    await expect(readIfThereBlock(getVaultFS(), 'a.md')).rejects.toThrow('ENOENT')
    expect(await isCertainlyMissingBlock(getVaultFS(), 'a.md')).toBe(false)
  })
  it('goes in the middle of the look: nobody can say, and that is no error of its own', async () => {
    vi.spyOn(getVaultFS(), 'exists').mockRejectedValue(new Error('EIO'))
    expect(await isCertainlyMissingBlock(getVaultFS(), 'a.md')).toBe(false)
  })
  it('looks at the folder only when a file is missing', async () => {
    const list = vi.spyOn(getVaultFS(), 'list')
    put('a.md', 'one')
    await readIfThereBlock(getVaultFS(), 'a.md')
    expect(list).not.toHaveBeenCalled()
    await readIfThereBlock(getVaultFS(), 'b.md')
    expect(list).toHaveBeenCalledTimes(1)
    list.mockRestore()
  })
  it('shares one look between many missing files, keeps a yes for a second and a no never', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1_000_000)
    const list = vi.fn(async () => { if (!vault.there) throw new Error('ENOENT: no such file or directory'); return { files: [], folders: [] } })
    const fs = { ...getVaultFS(), list }
    const ask = () => Promise.allSettled(Array.from({ length: 50 }, (_, i) => readIfThereBlock(fs, `${i}.md`)))
    await ask()
    await ask()
    expect(list).toHaveBeenCalledTimes(1)
    vault.there = false
    clock.mockReturnValue(1_001_001)
    expect((await ask()).every(answer => answer.status === 'rejected')).toBe(true)
    expect(list).toHaveBeenCalledTimes(2)
    vault.there = true
    expect((await ask()).every(answer => answer.status === 'fulfilled')).toBe(true)
    expect(list).toHaveBeenCalledTimes(3)
    clock.mockRestore()
  })
  it('and nothing is saved', async () => {
    vault.there = false
    expect(await addProjectBlock({ name: 'New' })).toBeNull()
    await expect(addRssFeedOrch('https://b.example')).rejects.toThrow()
    await expect(addWebSiteOrch('B', 'https://b.example', null)).rejects.toThrow()
    await expect(setCanvasProjectBindingBlock('home', 'b')).rejects.toThrow()
    await expect(setExplorerIconStylePreferenceOrch('filled')).rejects.toThrow()
    await expect(homeCanvasStorage.write([{ id: 't' } as never])).rejects.toThrow()
    expect(await appendManualSession(getVaultFS(), { key: 'b' } as never)).toBe(false)
    expect(vault.writes).toBe(0)
  })
})
