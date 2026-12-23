// `thinkspc settings`: what it lists, what it changes and where that lands, and what it will not do.
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PAGE_SECRETS_BLOCK, PAGE_SETTINGS_BLOCK } from '../electron/src/lego_blocks/pageSettingsCatalogBlock'
import { createSettingsQueueBlock, settingsQueueRootBlock } from '../electron/src/lego_blocks/settingsQueueCoreBlock'
import { readThreadsSettingsBlock } from '../electron/src/lego_blocks/threadsSettingsCoreBlock'
import { SETTINGS_SEARCH_ENTRIES_BLOCK } from '@/components/lego_blocks/units/settingsPagesBlock'
import { createSettingsFilesBlock } from '@/services/lego_blocks/integrations/settingsFilesBlock'
import { readSessionDefaultsBlock } from '@/services/lego_blocks/integrations/sessionDefaultsBlock'
import { createSettingsToolsBlock } from '@/services/lego_blocks/integrations/settingsToolsBlock'
import { settingsArgsBlock } from '@/services/lego_blocks/units/settingsCapabilityBlock'
import { HELD_SETTINGS_BLOCK, soundsLikeSecretBlock } from '@/services/lego_blocks/units/settingsNotForAgentsBlock'

let home = ''
let vaultRoot = ''
let userData = ''
let running = false
/** The app answers: wait for it, however long it takes. Nobody does: a moment is enough. */
let answers = false
let tools = createSettingsToolsBlock({ home: '/nowhere', userData: '/nowhere', vaultRoot: '/nowhere' })
const queue = () => createSettingsQueueBlock(settingsQueueRootBlock(home))
const inVault = (file: string) => path.join(vaultRoot, file)
const put = (file: string, value: unknown) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)) }
const json = (file: string) => JSON.parse(fs.readFileSync(file, 'utf-8'))
const set = (name: string, value: unknown, profile?: string) => tools['settings.set']({ name, value: typeof value === 'string' ? value : JSON.stringify(value), profile })
const get = async (name: string, profile?: string) => (await tools['settings.get']({ name, profile })).settings[0].value

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'settings-command-')))
  vaultRoot = path.join(home, 'Notes')
  userData = path.join(home, 'app')
  fs.mkdirSync(vaultRoot)
  running = false
  answers = false
  put(path.join(userData, 'state', 'vault-root.json'), { vaultRoot })
  tools = createSettingsToolsBlock({ home, userData, vaultRoot, isAppRunning: () => running, get waitMs() { return answers ? Infinity : 50 } })
})
afterEach(() => fs.rmSync(home, { recursive: true, force: true }))

/** Stands in for an open app: takes what waits, as main and the page do between them. */
function openApp(take: (name: string, value: unknown) => string | void = () => undefined) {
  running = answers = true
  const work = (async () => {
    while (answers) {
      for (const change of queue().waiting('default').changes) {
        const problem = take(change.name, change.value)
        await (problem ? queue().refuse('default', change.id, change.name, problem) : queue().done('default', change.id))
      }
      await new Promise(resolve => setTimeout(resolve, 5))
    }
  })()
  // Closed when its last write is done, or it writes into a folder the test has removed.
  return async () => { answers = false; await work; running = false }
}

describe('every row of Settings', () => {
  // Rows that do something now, or only say something: there is no value to set.
  const BUTTONS = ['Put it back as it came', 'Found in your sessions', 'See what AI is doing', 'What it can do', 'Models on this Mac', 'Read the folder again', 'Rebuild the search index', 'Fix drawing glitches', 'Add missing note IDs', 'Debug console', 'Reset this device', 'Build your own', 'Version', 'Name and icon']
  const KEYS: Record<string, string> = {
    'Claude Code': 'secrets.claudeSignIn', 'Local model': 'secrets.localModel', 'Add an AI': 'secrets.claude', 'Google Drive': 'secrets.google',
    'Use these AI sign-ins on your phone': 'secrets.claudeSignIn', 'Bring AI sign-ins from your Mac': 'secrets.claudeSignIn',
  }
  it('is a setting an agent can change, one only the person can, or a button', () => {
    const files = createSettingsFilesBlock({ home, userData, vaultRoot }).all()
    const known = [...Object.values(PAGE_SETTINGS_BLOCK), ...files].map(({ page, label }) => `${page}: ${label}`)
    const missing = SETTINGS_SEARCH_ENTRIES_BLOCK
      .filter(({ page, label }) => !known.includes(`${page}: ${label}`) && !BUTTONS.includes(label) && !HELD_SETTINGS_BLOCK.some(held => held.name === KEYS[label]))
      .map(({ page, label }) => `${page}: ${label}`)
    expect(missing).toEqual([])
  })
  it('has one name, and is listed with what it may be, where it is kept and when a change shows', async () => {
    const { settings, report } = await tools['settings.list']({})
    expect(new Set(settings.map(one => one.name)).size).toBe(settings.length)
    for (const one of settings.filter(answer => !HELD_SETTINGS_BLOCK.some(held => held.name === answer.name))) {
      expect(one.allowed, one.name).toBeTruthy()
      expect(one.where, one.name).toBeTruthy()
      expect(one.shows, one.name).toBeTruthy()
    }
    expect(report).toContain('appearance.theme')
    expect((await tools['settings.list']({ of: 'appearance' })).settings.every(one => one.name.startsWith('appearance.'))).toBe(true)
    await expect(tools['settings.list']({ of: 'nothing' })).rejects.toThrow('The first words are')
  })
})

describe('what is only the person\'s', () => {
  it.each(HELD_SETTINGS_BLOCK.map(held => [held.name, held] as const))('%s is refused, and says where', async (name, held) => {
    await expect(set(name, 'sk-something')).rejects.toThrow(held.place)
    expect(fs.existsSync(path.join(home, '.thinking-space'))).toBe(false)
  })
  it('covers each secret the page reports', () => {
    for (const name of PAGE_SECRETS_BLOCK) expect(HELD_SETTINGS_BLOCK.some(held => held.name === name && held.isSecret), name).toBe(true)
  })
  it.each(['ai.openaiKey', 'openai_api_key', 'github.token', 'google.clientId', 'claude.password', 'tabs.money.secret'])('a guess at one, %s, is told the same', async (name) => {
    await expect(set(name, 'x')).rejects.toThrow('The person types them in the app')
  })
  it('never takes a real setting for one', () => {
    const names = [...Object.keys(PAGE_SETTINGS_BLOCK), ...createSettingsFilesBlock({ home, userData, vaultRoot }).all().map(one => one.name)]
    expect(names.filter(name => soundsLikeSecretBlock(name) && name !== 'ai.readTokens')).toEqual([])
  })
  it('says whether one is saved, and never what it is', async () => {
    put(path.join(userData, 'secure-storage', 'github-source.v1.json'), { sealed: 'ghp_never' })
    await queue().saveNow('default', { values: {}, secrets: { 'secrets.claude': true } })
    expect(await get('secrets.github')).toBe('saved')
    expect(await get('secrets.claude')).toBe('saved')
    expect(await get('secrets.openai')).toBe('not saved')
    expect(JSON.stringify(await tools['settings.list']({}))).not.toContain('ghp_never')
  })
  it('lets nobody say yes to a tab\'s own code', async () => {
    put(path.join(userData, 'engines.json'), { money: 'yes' })
    expect(await get('tabs.engines')).toEqual(['money'])
    await expect(set('tabs.engines', '["other"]')).rejects.toThrow('only the person')
    expect(json(path.join(userData, 'engines.json'))).toEqual({ money: 'yes' })
  })
})

describe('a setting the page keeps', () => {
  it('waits while the app is closed', async () => {
    const { report } = await set('appearance.theme', 'kraft')
    expect(report).toContain('The app is closed')
    expect(queue().waiting('default').changes).toMatchObject([{ name: 'appearance.theme', value: 'kraft' }])
    expect((await tools['settings.get']({ name: 'appearance.theme' })).report).toContain('kraft waiting for the app')
  })
  it('is there when the command ends, with the app open', async () => {
    const close = openApp()
    const answer = await set('appearance.theme', 'kraft')
    await close()
    expect(answer.report).toContain('The app has it.')
    expect(answer.settings[0].value).toBe('kraft')
  })
  it('is an error when the app would not take it, and waits when nobody answers', async () => {
    const close = openApp(() => 'No.')
    await expect(set('appearance.theme', 'kraft')).rejects.toThrow('No.')
    await close()
    running = true
    expect((await set('appearance.theme', 'ink')).report).toContain('has not taken it')
    expect(queue().waiting('default').changes).toHaveLength(1)
  })
  it('is checked before it is left', async () => {
    await expect(set('appearance.theme', 'plaid')).rejects.toThrow('kraft')
    await expect(set('writing.textSize', '900')).rejects.toThrow()
    expect(queue().waiting('default').changes).toEqual([])
  })
})

describe('a setting in a file', () => {
  const ui = '.thinking-space/preferences/ui.json'

  it('changes its own part and keeps the rest, also what this version does not know', async () => {
    put(inVault(ui), { explorerIconStyle: 'outline', fromLater: { a: 1 }, aiActivityPrefs: { setMode: true, calendarMode: false, aiTitlesEnabled: true, restDays: [2], spawnPatterns: ['go'] } })
    await set('files.icons', 'filled')
    await set('ai.titles', 'off')
    expect(json(inVault(ui))).toMatchObject({ explorerIconStyle: 'filled', fromLater: { a: 1 }, aiActivityPrefs: { setMode: true, aiTitlesEnabled: false, restDays: [2], spawnPatterns: ['go'] } })
  })
  it('leaves a file it cannot read, or that iCloud has not brought down', async () => {
    put(inVault(ui), '{ half')
    await expect(set('files.icons', 'filled')).rejects.toThrow('nothing was changed')
    expect(fs.readFileSync(inVault(ui), 'utf-8')).toBe('{ half')
    fs.rmSync(inVault(ui))
    put(inVault('.thinking-space/preferences/.ui.json.icloud'), 'x')
    await expect(set('files.icons', 'filled')).rejects.toThrow('iCloud')
    expect(fs.existsSync(inVault(ui))).toBe(false)
  })
  it('is put back when an open app saved its older copy over it', async () => {
    let first = true
    const close = openApp((name) => {
      expect(name).toBe('@reread')
      if (first) { first = false; put(inVault(ui), { explorerIconStyle: 'outline' }) }
    })
    const { report } = await set('files.icons', 'filled')
    await close()
    expect(first).toBe(false)
    expect(json(inVault(ui)).explorerIconStyle).toBe('filled')
    expect(report).toContain('The app has read it again.')
  })
  it('says so when it will not stay', async () => {
    const close = openApp(() => { put(inVault(ui), { explorerIconStyle: 'outline' }) })
    await expect(set('files.icons', 'filled')).rejects.toThrow('did not stay')
    await close()
  })
  it('leaves no nudge behind when no window takes it', async () => {
    running = true
    await set('files.icons', 'filled')
    expect(queue().waiting('default').changes).toEqual([])
  })

  it.each<[string, unknown]>([
    ['appearance.selectionColour', '#112233'], ['home.dailyTiles', true], ['home.animations', false], ['activity.calendar', 'dates'], ['activity.resetDays', [1, 4]],
    ['activity.agentOpenings', ['You are']], ['activity.leftOut', ['a/b']], ['advanced.readTimes', ['03:00', '14:30']], ['accounts.githubRepos', [{ owner: 'a', repo: 'b', branch: 'main' }]],
    ['files.folderColours', [{ folderPath: 'areas/health', color: '#112233', includeDescendants: true }]],
    ['you.name', 'Robin'], ['you.symbol', 'R'], ['you.memories', ['Likes tea']], ['feed.tags', ['work']], ['activity.screenTime', true], ['activity.dailySummaries', false], ['threads.person', 'robin'],
    ['threads.repo', 'robin/threads'], ['threads.keepOff', ['secret-work']],
  ])('%s is read back as it was set', async (name, value) => {
    await set(name, value)
    expect(await get(name)).toMatchObject(value as object)
  })
  it('gives the threads commands and the app what was set', async () => {
    await set('threads.repo', 'robin/threads')
    expect(readThreadsSettingsBlock(home).repo).toBe('robin/threads')
    await expect(set('threads.repo', 'nonsense')).rejects.toThrow()
  })
  it('gives new sessions the model and the compacting that were set, and stops at a file it cannot read', async () => {
    expect(readSessionDefaultsBlock(home)).toEqual({ model: '', compactAt: '' })
    await set('sessions.model', 'claude-opus-5-6')
    await tools['settings.set']({ name: 'sessions.compactAt', value: '50' })
    expect(readSessionDefaultsBlock(home)).toEqual({ model: 'claude-opus-5-6', compactAt: '50' })
    await expect(set('sessions.model', '--resume')).rejects.toThrow('It takes the name of a model')
    await expect(set('sessions.compactAt', '100')).rejects.toThrow('1 to 99')
    await set('sessions.model', '')
    expect(readSessionDefaultsBlock(home).model).toBe('')
    put(path.join(home, '.thinking-space', 'sessions.json'), { model: 5 })
    expect(() => readSessionDefaultsBlock(home)).toThrow('cannot be read')
  })
  it('says no to a value the app would drop or change', async () => {
    for (const [name, value] of [['appearance.selectionColour', 'reddish'], ['advanced.readTimes', ['25:00']], ['activity.resetDays', [7]], ['files.folderColours', [{ folderPath: 'a', color: 'red' }]], ['feed.sources', [{ url: 'ftp://x', title: 'x' }]]] as const) {
      await expect(set(name, value), name).rejects.toThrow()
    }
    expect(fs.existsSync(inVault('.thinking-space'))).toBe(false)
  })

  it('feeds and web cards get an id, and a card cannot name another\'s sign-in', async () => {
    await set('feed.sources', [{ url: 'https://example.org/feed', title: 'Example' }])
    expect(await get('feed.sources')).toMatchObject([{ id: expect.any(String), url: 'https://example.org/feed' }])
    await set('home.sites', [{ name: 'Example', url: 'https://example.org', partition: 'persist:google' }])
    const [site] = json(inVault('.thinking-space/preferences/web-sites.json')).bookmarks
    expect(site.partition).not.toBe('persist:google')
    expect(site.partition).toContain(site.id)
  })

  it('projects are made, changed and taken off the list', async () => {
    await set('projects.new', { name: 'Garden', key: 'garden', mission: 'Grow', folders: ['areas/garden'] })
    await set('projects.garden.colour', '#112233')
    expect(await get('projects.garden.folders')).toEqual(['areas/garden'])
    expect(json(inVault('.thinking-space/projects.json')).projects).toMatchObject([{ key: 'garden', color: '#112233', mission: 'Grow', uuid: expect.stringMatching(/-/) }])
    expect(fs.readFileSync(inVault('.thinking-space/projects.md'), 'utf-8')).toContain('Garden')
    await expect(set('projects.new', { name: 'Again', key: 'garden' })).rejects.toThrow('garden')
    await expect(set('projects.other.name', 'X')).rejects.toThrow('no project')
    await set('projects.remove', 'garden')
    expect(json(inVault('.thinking-space/projects.json')).projects).toEqual([])
  })
  it('a tab has its name, folders and own choices, and nothing outside the vault', async () => {
    put(inVault('personal-tabs/money/settings.json'), { currency: 'EUR', show: 'all' })
    await set('tabs.money.name', 'Cash')
    await set('tabs.money.folders', [{ path: 'Money', indexed: true }])
    await set('tabs.money.choices', { currency: 'INR' })
    expect(await get('tabs.money.name')).toBe('Cash')
    expect(await get('tabs.money.folders')).toEqual([{ path: 'Money', indexed: true }])
    expect(json(inVault('personal-tabs/money/settings.json'))).toEqual({ currency: 'INR', show: 'all' })
    await expect(set('tabs.money.folders', [{ path: '../x' }])).rejects.toThrow()
    await expect(set('tabs.../../x.name', 'x')).rejects.toThrow()
  })
  it('a linked folder keeps its id, and the home folder is too broad', async () => {
    const papers = path.join(home, 'papers'); const code = path.join(home, 'code')
    fs.mkdirSync(papers); fs.mkdirSync(code)
    await set('files.linkedFolders', [{ path: papers, kind: 'papers' }])
    const [{ id }] = json(path.join(userData, 'linked-folders.json'))
    await set('files.linkedFolders', [{ path: papers, kind: 'papers' }, { path: code, kind: 'code' }])
    expect(json(path.join(userData, 'linked-folders.json'))[0].id).toBe(id)
    await expect(set('files.linkedFolders', [{ path: home, kind: 'code' }])).rejects.toThrow('too broad')
  })
  it('Edit Mode needs a copy of the source first', async () => {
    await expect(set('advanced.editMode', 'on')).rejects.toThrow('advanced.sourceFolder')
    const source = path.join(home, 'source')
    put(path.join(source, 'package.json'), {})
    await set('advanced.sourceFolder', source)
    await set('advanced.editMode', 'on')
    expect(json(path.join(userData, 'state', 'source-config.json'))).toMatchObject({ mode: 'live-source', sourcePath: source })
  })
  it('a profile is added and changed, each with a folder of its own, and never deleted', async () => {
    const work = path.join(home, 'Work'); fs.mkdirSync(work)
    await set('profiles.new', { name: 'Work', folder: work })
    const { id } = createSettingsFilesBlock({ home, userData, vaultRoot }).profiles().find(one => one.name === 'Work')!
    await set(`profiles.${id}.colour`, '#112233')
    expect(await get(`profiles.${id}.colour`)).toBe('#112233')
    await expect(set(`profiles.${id}.folder`, vaultRoot)).rejects.toThrow()
    await expect(set('profiles.remove', id)).rejects.toThrow('only the person')
    // Another profile's setting goes to its own folder and its own queue.
    await set('files.icons', 'filled', 'work')
    await set('appearance.theme', 'ink', 'Work')
    expect(json(path.join(work, ui)).explorerIconStyle).toBe('filled')
    expect(fs.existsSync(inVault(ui))).toBe(false)
    expect(queue().waiting(id).changes).toHaveLength(1)
    expect(queue().waiting('default').changes).toHaveLength(0)
    await expect(set('files.icons', 'filled', 'nobody')).rejects.toThrow('no profile')
  })
})

describe('the words after `thinkspc settings`', () => {
  it('may leave the flags out', () => {
    expect(settingsArgsBlock('settings.set', ['appearance.theme', 'kraft'])).toEqual(['--name=appearance.theme', '--value=kraft'])
    expect(settingsArgsBlock('settings.get', ['appearance.theme'])).toEqual(['--name=appearance.theme'])
    expect(settingsArgsBlock('settings.list', ['appearance'])).toEqual(['--of=appearance'])
  })
})
