import * as fs from 'node:fs'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { atomicWriteFileBlock } from '../../../../electron/src/lego_blocks/atomicWriteBlock'
import { addLinkedFolderBlock, type LinkedFolderBlock } from '../../../../electron/src/lego_blocks/linkedFoldersBlock'
import { createProfileRegistryBlock, DEFAULT_PROFILE_ID_BLOCK, type ProfileRecordBlock } from '../../../../electron/src/lego_blocks/profileRegistryCoreBlock'
import { checkHexColourBlock, checkSettingValueBlock, sameSettingValueBlock, textKindBlock, wordListKindBlock, type SettingKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import { localModelControlPathBlock, readLocalModelControlBlock, writeLocalModelControlBlock, type LocalModelControlBlock } from '../../../../electron/src/lego_blocks/localModelControlCoreBlock'
import { checkThreadsSettingsBlock, readThreadsSettingsBlock, threadsSettingsPathBlock, writeThreadsSettingsBlock, type ThreadsSettingsBlock } from '../../../../electron/src/lego_blocks/threadsSettingsCoreBlock'
import { readVaultWritePrefsFileBlock, vaultPrefKeyBlock, writeVaultWritePrefFileBlock } from '../../../../electron/src/lego_blocks/vaultWritePrefsCoreBlock'
import { cleanPersonalTabNameBlock } from '../units/personalTabNamesBlock'
import { explainProjectKeyIssueBlock, normalizeProjectRootBlock, normalizeProjectsFileBlock, relativizeProjectRootBlock, type ProjectBlock } from '../units/projectBlock'
import { PROJECT_KINDS_BLOCK } from '../units/projectKindBlock'
import { SESSION_DEFAULT_KINDS_BLOCK, sessionDefaultsPathBlock, type SessionDefaultsBlock } from './sessionDefaultsBlock'
import { renderProjectsMarkdownBlock } from '../units/projectRegistryBlock'
import { generateFeedIdBlock, generateGroupIdBlock, normalizeRssFeedPreferencesBlock } from '../units/rssFeedBlock'
import { TAB_FOLDER_GRANTS_ROOT_BLOCK, checkTabDataFoldersBlock, cleanTabVaultPathBlock, type TabDataFolderBlock } from '../units/tabDataFoldersBlock'
import { USER_PROFILE_FILE_PATH_BLOCK, applyUserProfilePatchBlock, getDefaultUserProfileBlock, hasUserNameBlock, sanitizeUserProfileBlock, type UserProfilePatchBlock } from '../units/userProfileBlock'
import {
  normalizeExplorerFolderColorPreferencesBlock,
  normalizeGithubSourceReposPreferenceBlock,
  normalizeMoonSceneMessagesPreferenceBlock,
  normalizeVaultUiPreferencesBlock,
  type AiActivityRoamingPrefsBlock,
  type VaultUiPreferencesBlock,
} from '../units/vaultUiPreferencesBlock'
import { buildWebSitePartitionBlock, generateWebSiteGroupIdBlock, generateWebSiteIdBlock } from '../units/webSiteBlock'

// The settings kept in files, for `thinkspc settings`: in the vault (every
// device has them) and on this Mac. Each knows how to read itself, what it may
// be, and how to change its own part of a file and nothing else in it.
//
// Every change reads the file as it is now, is refused when the file cannot be
// read (it would be replaced with little), and lands whole or not at all.

export interface FileSettingBlock {
  name: string
  /** The page of Settings it is on, and its row's words there. */
  page: string
  label: string
  kind: SettingKindBlock
  file: string
  /** When a running app shows it; left out when at once. */
  needs?: string
  /** Left out for one that only does something, such as adding a project. */
  read?: () => unknown
  write: (value: unknown) => Promise<void>
  /** Whether what is read back is what was asked for, when that is not "the same". */
  isKept?: (now: unknown, asked: unknown) => boolean
}

export interface SettingsPlacesBlock {
  home: string
  /** The app's data folder on this Mac. */
  userData: string
  /** The folder of the profile named. */
  vaultRoot: string
}

const onOff: SettingKindBlock = { type: 'switch' }
const PREFERENCES = '.thinking-space/preferences'
const restart = 'a restart'
const pageAgain = 'opening its page again'

// ── Files ──

/** A file's JSON, or null when there is none. Throws, in plain words, on one that is there and cannot be read. */
function readJson(file: string): unknown {
  let raw: string
  try {
    raw = fs.readFileSync(file, 'utf-8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    // iCloud keeps a file it has not brought down as a small one beside it.
    if (fs.existsSync(path.join(path.dirname(file), `.${path.basename(file)}.icloud`))) throw new Error(`${file} is in iCloud and not on this Mac yet, so nothing was changed.`)
    return null
  }
  if (!raw.trim()) return null
  try { return JSON.parse(raw) } catch { throw new Error(`${file} cannot be read as JSON, so nothing was changed. Mend it first.`) }
}

function readObject(file: string): Record<string, unknown> {
  const found = readJson(file)
  if (found === null) return {}
  if (typeof found !== 'object' || Array.isArray(found)) throw new Error(`${file} does not hold names and values, so nothing was changed.`)
  return found as Record<string, unknown>
}

const writeJson = async (file: string, value: unknown) => {
  await fs.promises.mkdir(path.dirname(file), { recursive: true })
  await atomicWriteFileBlock(file, `${JSON.stringify(value, null, 2)}\n`)
}

function existingFolder(text: string, home: string): string {
  const full = text === '~' || text.startsWith('~/') ? path.join(home, text.slice(1)) : text
  if (!path.isAbsolute(full)) throw new Error('Give the folder\'s full path.')
  if (!fs.statSync(full, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`There is no folder ${full}.`)
  return path.resolve(full)
}

/** Not the whole disk, nor the home folder or anything above it. */
function specificFolder(text: string, home: string): string {
  const folder = existingFolder(text, home)
  const real = fs.realpathSync(folder)
  const realHome = fs.existsSync(home) ? fs.realpathSync(home) : home
  if (real === path.dirname(real) || real === realHome || realHome.startsWith(`${real}${path.sep}`)) throw new Error('That folder is too broad. Name the specific one.')
  return folder
}

// ── Checks ──

const record = (value: unknown, what: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Each ${what} is written {…}.`)
  return value as Record<string, unknown>
}
const list = (value: unknown, says: string): unknown[] => {
  if (!Array.isArray(value)) throw new Error(`It takes ${says}.`)
  return value
}

/** A list the app tidies when it reads it: refused when the app would drop an item or keep another value for it. */
function tidiedList<Item extends object>(says: string, what: string, tidy: (value: unknown) => Item[] | null): SettingKindBlock {
  return {
    type: 'json',
    says,
    check: (value) => {
      const given = list(value, says).map(item => record(item, what))
      const kept = tidy(given) ?? []
      if (kept.length !== given.length) throw new Error(`The app would leave out ${given.length - kept.length} of these. It takes ${says}.`)
      given.forEach((item, index) => {
        for (const [key, asked] of Object.entries(item)) {
          const held = (kept[index] as Record<string, unknown>)[key]
          if (!sameSettingValueBlock(held, asked)) throw new Error(`${what} ${index + 1}: the app would keep ${JSON.stringify(held) ?? 'nothing'} for ${key}, not ${JSON.stringify(asked)}.`)
        }
      })
      return kept
    },
  }
}

const text = (value: unknown, what: string, max = 2000): string => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${what} is needed, in words.`)
  return value.trim()
}
const webAddress = (value: unknown): string => {
  const url = text(value, 'An address (url)')
  if (!/^https?:\/\/[^\s/]+/i.test(url)) throw new Error('An address starts with http:// or https://.')
  return url
}
const uniqueIds = <Item extends { id: string }>(items: Item[]): Item[] => {
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Two of these have the same id.')
  return items
}
const ownId = (value: unknown, make: () => string): string => {
  if (value === undefined) return make()
  if (typeof value !== 'string' || !/^[\w.-]{1,120}$/.test(value)) throw new Error('An id is letters, digits, dashes, dots and underscores. Leave it out for a new one.')
  return value
}

export function createSettingsFilesBlock({ home, userData, vaultRoot }: SettingsPlacesBlock) {
  const vaultFile = (relative: string) => path.join(vaultRoot, relative)
  const stateFile = (name: string) => path.join(userData, 'state', name)

  // ── In the vault: ui.json ──

  const uiFile = vaultFile(`${PREFERENCES}/ui.json`)
  const ui = (): VaultUiPreferencesBlock => normalizeVaultUiPreferencesBlock(readJson(uiFile))
  const inUi = (name: string, page: string, label: string, kind: SettingKindBlock, read: (now: VaultUiPreferencesBlock) => unknown, change: (value: never, now: VaultUiPreferencesBlock) => object): FileSettingBlock => ({
    name, page, label, kind, file: uiFile,
    read: () => read(ui()),
    write: async (value) => { await writeJson(uiFile, { ...readObject(uiFile), ...change(value as never, ui()) }) },
  })
  const activity = (patch: Partial<AiActivityRoamingPrefsBlock>, now: VaultUiPreferencesBlock) => ({ aiActivityPrefs: { ...now.aiActivityPrefs, ...patch } })
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

  const uiSettings: FileSettingBlock[] = [
    inUi('appearance.selectionColour', 'appearance', 'Selection colour', { type: 'text', says: 'system, or a colour #rrggbb', check: value => (value === 'system' ? value : checkHexColourBlock(value)) },
      now => now.explorerSelectedColor, (value: string) => ({ explorerSelectedColor: value, explorerSelectedColorPicked: value !== 'system' })),
    inUi('files.icons', 'explorer', 'Icons', { type: 'choice', values: ['outline', 'filled'] }, now => now.explorerIconStyle, (value: string) => ({ explorerIconStyle: value })),
    inUi('files.folderColours', 'explorer', 'Folder colours',
      tidiedList('a JSON list of {"folderPath":"areas/health","color":"#rrggbb","includeDescendants":true}', 'Rule', normalizeExplorerFolderColorPreferencesBlock),
      now => now.explorerFolderColorRules, (value: unknown) => ({ explorerFolderColorRules: value })),
    inUi('home.dailyTiles', 'home', 'Daily insight and memorization tiles', onOff, now => now.showDailyHighlights, (value: boolean) => ({ showDailyHighlights: value })),
    inUi('home.animations', 'home', 'Play little animations', onOff, now => now.moonSceneIdleAnimationsEnabled, (value: boolean) => ({ moonSceneIdleAnimationsEnabled: value })),
    inUi('home.messages', 'home', 'Messages',
      tidiedList('a JSON list of {"speaker":"astronaut|clawd","text","startTime":"HH:MM","endTime":"HH:MM","animation","enabled"}', 'Message', normalizeMoonSceneMessagesPreferenceBlock),
      now => now.moonSceneMessages, (value: unknown) => ({ moonSceneMessages: value })),
    inUi('activity.calendar', 'ai_activity', 'Calendar', { type: 'choice', values: ['weeks', 'dates', 'sets'] },
      ({ aiActivityPrefs: { setMode, calendarMode } }) => (setMode === null && calendarMode === null ? null : setMode ? 'sets' : calendarMode ? 'dates' : 'weeks'),
      (value: string, now) => activity({ setMode: value === 'sets', calendarMode: value === 'dates' }, now)),
    inUi('activity.resetDays', 'ai_activity', 'Mark the day Claude’s limit resets', {
      type: 'json',
      says: 'a JSON list of weekdays, 0 (Sunday) to 6 (Saturday)',
      check: (value) => {
        const days = list(value, 'a JSON list of weekdays, 0 (Sunday) to 6 (Saturday)')
        if (days.some(day => !Number.isInteger(day) || (day as number) < 0 || (day as number) > 6)) throw new Error('A weekday is 0 (Sunday) to 6 (Saturday).')
        return [...new Set(days as number[])].sort((a, b) => a - b)
      },
    }, now => now.aiActivityPrefs.restDays, (value: number[], now) => activity({ restDays: value }, now)),
    inUi('activity.agentOpenings', 'ai_activity', 'Count as an agent’s', wordListKindBlock('first words that mark a session as an agent\'s'), now => now.aiActivityPrefs.spawnPatterns, (value: string[], now) => activity({ spawnPatterns: value }, now)),
    inUi('activity.leftOut', 'ai_activity', 'Files left out of activity', wordListKindBlock('folders in the vault'), now => now.fileActivityIgnoredPaths, (value: string[]) => ({ fileActivityIgnoredPaths: value })),
    inUi('ai.titles', 'ai', 'Session titles and day summaries', onOff, now => now.aiActivityPrefs.aiTitlesEnabled, (value: boolean, now) => activity({ aiTitlesEnabled: value }, now)),
    inUi('accounts.githubRepos', 'accounts', 'GitHub',
      tidiedList('a JSON list of {"owner","repo","branch"}', 'Repo', normalizeGithubSourceReposPreferenceBlock),
      now => now.githubSourceRepos, (value: unknown) => ({ githubSourceRepos: value })),
    inUi('advanced.readTimes', 'advanced', 'Read the folder again at set times', {
      type: 'json',
      says: 'a JSON list of times "HH:MM", empty for never',
      check: (value) => {
        const times = list(value, 'a JSON list of times "HH:MM", empty for never')
        if (times.some(time => typeof time !== 'string' || !HHMM.test(time))) throw new Error('A time is written HH:MM, from 00:00 to 23:59.')
        return [...new Set(times as string[])].sort()
      },
    }, ({ schedulerTasks }) => { const task = schedulerTasks.find(one => one.action === 'vault_sync'); return task?.enabled ? task.timesOfDay : [] },
    (value: string[], { schedulerTasks }) => {
      const task = schedulerTasks.find(one => one.action === 'vault_sync') ?? { id: 'vault-sync', action: 'vault_sync', enabled: false, timesOfDay: ['03:00'] }
      return { schedulerTasks: [{ ...task, enabled: value.length > 0, timesOfDay: value.length > 0 ? value : task.timesOfDay }, ...schedulerTasks.filter(one => one.action !== 'vault_sync')] }
    }),
  ]

  // ── In the vault: files of their own ──

  const feedsFile = vaultFile(`${PREFERENCES}/rss-feeds.json`)
  const feeds = () => normalizeRssFeedPreferencesBlock(readJson(feedsFile))
  const inFeeds = (name: string, label: string, key: 'feeds' | 'groups' | 'presetTags', kind: SettingKindBlock): FileSettingBlock => ({
    name, page: 'rss', label, kind, file: feedsFile, needs: 'opening the Feed again',
    read: () => feeds()[key],
    write: async (value) => {
      const found = readJson(feedsFile)
      await writeJson(feedsFile, { ...(found && !Array.isArray(found) ? found : {}), ...feeds(), [key]: value })
    },
  })
  const feedListSays = 'a JSON list of {"url","title","groupId"?,"inMergedViews"?:"show|readable|hidden","trust"?:"high|normal|low"}; leave out id for a new one'
  const groupListSays = 'a JSON list of {"name","parentGroupId"?}; leave out id for a new one'
  const checkGroups = (value: unknown, makeId: () => string) => {
    const groups = uniqueIds(list(value, groupListSays).map((raw) => {
      const group = record(raw, 'group')
      return { ...group, id: ownId(group.id, makeId), name: text(group.name, 'A group\'s name', 200), parentGroupId: (group.parentGroupId ?? null) as string | null }
    }))
    for (const group of groups) if (group.parentGroupId !== null && !groups.some(one => one.id === group.parentGroupId && one.id !== group.id)) throw new Error(`"${group.name}" is in a group that is not in the list.`)
    return groups
  }

  const sitesFile = vaultFile(`${PREFERENCES}/web-sites.json`)
  const sites = () => { const found = readObject(sitesFile); return { bookmarks: (found.bookmarks ?? []) as Array<Record<string, unknown>>, groups: (found.groups ?? []) as unknown[] } }
  const siteSays = 'a JSON list of {"name","url","groupId"?}; leave out id for a new one'

  const profileFile = vaultFile(USER_PROFILE_FILE_PATH_BLOCK)
  const person = () => { const found = readJson(profileFile); return found ? sanitizeUserProfileBlock(found as object) : getDefaultUserProfileBlock() }
  const inProfile = (name: string, label: string, kind: SettingKindBlock, read: () => unknown, change: (value: never) => UserProfilePatchBlock): FileSettingBlock => ({
    name, page: 'profile', label, kind, file: profileFile, read,
    write: async (value) => { await writeJson(profileFile, { ...readObject(profileFile), ...applyUserProfilePatchBlock(person(), change(value as never)) }) },
  })

  const vaultSettings: FileSettingBlock[] = [
    ...uiSettings,
    inProfile('you.name', 'Name', textKindBlock('a name of up to 72 letters', 72, /\S/), () => (hasUserNameBlock(person()) ? person().name : null), (name: string) => ({ name })),
    inProfile('you.symbol', 'Symbol', { type: 'text', says: 'one or two letters, or an emoji', check: (value) => { if (!value || Array.from(value).length > 2) throw new Error('It takes one or two letters, or an emoji.'); return value } }, () => person().symbol, (symbol: string) => ({ symbol })),
    inProfile('you.memories', 'What AI knows about you', wordListKindBlock('lines, each up to 600 letters', (line) => { if (line.length > 600) throw new Error('A line is up to 600 letters.'); return line }, 200), () => person().memories, (memories: string[]) => ({ memories })),
    inFeeds('feed.sources', 'What you follow', 'feeds', {
      type: 'json',
      says: feedListSays,
      check: value => uniqueIds(list(value, feedListSays).map((raw) => {
        const feed = record(raw, 'feed')
        if (feed.inMergedViews !== undefined && !['show', 'readable', 'hidden'].includes(feed.inMergedViews as string)) throw new Error('inMergedViews is show, readable or hidden.')
        if (feed.trust !== undefined && !['high', 'normal', 'low'].includes(feed.trust as string)) throw new Error('trust is high, normal or low.')
        const url = webAddress(feed.url)
        return { ...feed, id: ownId(feed.id, generateFeedIdBlock), url, title: text(feed.title ?? new URL(url).hostname, 'A title', 300) }
      })),
    }),
    inFeeds('feed.groups', 'New group', 'groups', { type: 'json', says: groupListSays, check: value => checkGroups(value, generateGroupIdBlock) }),
    inFeeds('feed.tags', 'Quick tags', 'presetTags', wordListKindBlock('tags')),
    {
      name: 'home.sites', page: 'home', label: 'Web card sites', file: sitesFile, needs: pageAgain,
      kind: {
        type: 'json',
        says: siteSays,
        check: value => uniqueIds(list(value, siteSays).map((raw) => {
          const site = record(raw, 'site')
          const url = webAddress(site.url)
          const id = ownId(site.id, generateWebSiteIdBlock)
          // Where its sign-in is kept follows from the id; it is never another site's or the app's own.
          return { id, name: text(site.name ?? new URL(url).hostname, 'A name', 300), url, partition: buildWebSitePartitionBlock(id), groupId: (site.groupId ?? null) as string | null }
        })),
      },
      read: () => sites().bookmarks,
      write: async (value) => { await writeJson(sitesFile, { ...readObject(sitesFile), groups: sites().groups, bookmarks: value }) },
    },
    {
      name: 'home.siteGroups', page: 'home', label: 'Web card sites', file: sitesFile, needs: pageAgain,
      kind: { type: 'json', says: groupListSays, check: value => checkGroups(value, generateWebSiteGroupIdBlock) },
      read: () => sites().groups,
      write: async (value) => { await writeJson(sitesFile, { ...readObject(sitesFile), bookmarks: sites().bookmarks, groups: value }) },
    },
  ]

  // ── In the vault: one tab's ──

  const tabFiles = (id: string) => ({ name: vaultFile(`${PREFERENCES}/personal-tabs/${id}.json`), folders: vaultFile(`${TAB_FOLDER_GRANTS_ROOT_BLOCK}/${id}.json`), choices: vaultFile(`personal-tabs/${id}/settings.json`) })
  const TAB_FIELDS = ['name', 'icon', 'folders', 'choices'] as const
  function tabSetting(id: string, field: string): FileSettingBlock | null {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id)) return null
    const files = tabFiles(id)
    const base = { name: `tabs.${id}.${field}`, page: `tab:${id}` }
    if (field === 'name' || field === 'icon') {
      const key = field === 'name' ? 'label' : 'iconText'
      const says = field === 'name' ? 'up to 40 letters, empty for the tab\'s own' : 'up to three letters or an emoji, empty for the tab\'s own'
      return {
        ...base, label: field === 'name' ? 'Name' : 'Icon', file: files.name,
        kind: { type: 'text', says, check: (value) => { if (cleanPersonalTabNameBlock({ [key]: value })[key] !== value) throw new Error(`It takes ${says}.`); return value } },
        read: () => cleanPersonalTabNameBlock(readObject(files.name))[key],
        write: async (value) => { await writeJson(files.name, { ...cleanPersonalTabNameBlock(readObject(files.name)), [key]: value }) },
      }
    }
    if (field === 'folders') {
      const says = 'a JSON list of {"path":"Money/statements","indexed":true}, folders inside the vault'
      return {
        ...base, label: 'Folders it may use', file: files.folders,
        kind: {
          type: 'json',
          says,
          check: (value) => {
            const problem = checkTabDataFoldersBlock(list(value, says))
            if (problem) throw new Error(problem)
            return (value as TabDataFolderBlock[]).map(folder => ({ path: cleanTabVaultPathBlock(folder.path) as string, indexed: folder.indexed !== false }))
          },
        },
        read: () => readObject(files.folders).folders ?? [],
        write: async (value) => { await writeJson(files.folders, { folders: value }) },
      }
    }
    if (field !== 'choices') return null
    return {
      ...base, label: 'The tab\'s own choices', file: files.choices, needs: 'opening the tab again',
      kind: { type: 'json', says: 'JSON {"<name>": <value>}: those are changed, the rest is kept. Only the tab knows what each may be', check: value => record(value, 'tab\'s choices') },
      read: () => readObject(files.choices),
      write: async (value) => { await writeJson(files.choices, { ...readObject(files.choices), ...(value as object) }) },
      isKept: (now, asked) => Object.entries(asked as object).every(([key, value]) => sameSettingValueBlock((now as Record<string, unknown>)[key], value)),
    }
  }
  const namesIn = (folder: string, isOne: (entry: fs.Dirent) => boolean, name: (entry: fs.Dirent) => string) => {
    try { return fs.readdirSync(folder, { withFileTypes: true }).filter(isOne).map(name) } catch { return [] }
  }
  const tabIds = () => [...new Set([
    ...namesIn(vaultFile('personal-tabs'), entry => entry.isDirectory() && !/^[._]/.test(entry.name), entry => entry.name),
    ...namesIn(vaultFile(`${PREFERENCES}/personal-tabs`), entry => entry.name.endsWith('.json') && !entry.name.startsWith('.'), entry => entry.name.slice(0, -5)),
  ])].sort()

  // ── In the vault: projects ──

  const projectsFile = vaultFile('.thinking-space/projects.json')
  function projects(): ProjectBlock[] {
    const found = readJson(projectsFile)
    if (found === null) return []
    const kept = normalizeProjectsFileBlock(found)
    // The app would drop what it does not understand at its next save; this must not.
    if (!kept || kept.projects.length !== (found as { projects: unknown[] }).projects.length) throw new Error(`${projectsFile} holds projects this version does not understand, so nothing was changed.`)
    return kept.projects
  }
  async function saveProjects(next: ProjectBlock[]) {
    const version = 3
    await writeJson(projectsFile, { version, projects: next })
    await atomicWriteFileBlock(vaultFile('.thinking-space/projects.md'), renderProjectsMarkdownBlock(next))
  }
  const projectCalled = (name: string) => projects().find(project => project.key === name || project.uuid === name)
  const colour: SettingKindBlock = { type: 'text', says: 'a colour #rrggbb, or empty for the app\'s choice', check: value => (value === '' ? '' : checkHexColourBlock(value)) }
  const words = (max: number) => textKindBlock(`words, up to ${max} letters`, max)
  const PROJECT_FIELDS: Record<string, { key: keyof ProjectBlock; label: string; kind: SettingKindBlock }> = {
    name: { key: 'name', label: 'Name', kind: textKindBlock('a name', 200, /\S/) },
    mission: { key: 'mission', label: 'Mission', kind: words(4000) },
    description: { key: 'description', label: 'Description', kind: words(8000) },
    folders: { key: 'roots', label: 'Folders', kind: wordListKindBlock('folders, inside the vault or full paths', folder => relativizeProjectRootBlock(normalizeProjectRootBlock(folder), vaultRoot) || (() => { throw new Error('The whole vault cannot be one project\'s folder.') })()) },
    aliases: { key: 'aliases', label: 'Also known as', kind: wordListKindBlock('names') },
    group: { key: 'group', label: 'Group', kind: words(200) },
    colour: { key: 'color', label: 'Colour', kind: colour },
    kind: { key: 'kind', label: 'Kind of work', kind: { type: 'choice', values: ['', ...PROJECT_KINDS_BLOCK] } },
  }
  function projectSetting(called: string, field: string): FileSettingBlock | null {
    const known = Object.prototype.hasOwnProperty.call(PROJECT_FIELDS, field) ? PROJECT_FIELDS[field] : undefined
    if (!known) return null
    const find = () => { const project = projectCalled(called); if (!project) throw new Error(`There is no project "${called}". Its key is the first word of each line in: thinkspc settings list projects.`); return project }
    return {
      name: `projects.${called}.${field}`, page: 'projects', label: known.label, kind: known.kind, file: projectsFile,
      read: () => find()[known.key],
      write: async (value) => { const { uuid } = find(); await saveProjects(projects().map(project => (project.uuid === uuid ? { ...project, [known.key]: value } : project))) },
    }
  }
  const newProjectSays = 'JSON {"name","key"?,"mission"?,"description"?,"folders"?,"aliases"?,"group"?,"colour"?,"kind"?}'
  const projectActions: FileSettingBlock[] = [
    {
      name: 'projects.new', page: 'projects', label: 'New project', file: projectsFile,
      kind: {
        type: 'json',
        says: newProjectSays,
        check: (value) => {
          const given = record(value, 'project')
          const { key, ...fields } = given
          const project: Record<string, unknown> = { uuid: '', key: '', name: '', mission: '', description: '', roots: [], group: '', aliases: [], color: '', kind: '' }
          for (const [field, asked] of Object.entries(fields)) {
            const known = Object.prototype.hasOwnProperty.call(PROJECT_FIELDS, field) ? PROJECT_FIELDS[field] : undefined
            if (!known) throw new Error(`A project has no ${field}. It takes ${newProjectSays}.`)
            project[known.key] = checkSettingValueBlock(known.kind, asked)
          }
          if (!project.name) throw new Error('A project needs a name.')
          project.key = key ?? project.name
          const issue = explainProjectKeyIssueBlock(project.key as string, new Set(projects().map(one => one.key)))
          if (issue) throw new Error(`"${String(project.key)}" cannot be its key (${issue}): the key names its folders and never changes. Give another with "key".`)
          return project
        },
      },
      write: async (value) => { await saveProjects([...projects(), { ...(value as ProjectBlock), uuid: randomUUID() }]) },
    },
    {
      name: 'projects.remove', page: 'projects', label: 'New project', file: projectsFile,
      kind: textKindBlock('a project\'s key. Its files stay', 200, /\S/),
      write: async (value) => {
        const gone = projectCalled(value as string)
        if (!gone) throw new Error(`There is no project "${String(value)}".`)
        await saveProjects(projects().filter(project => project.uuid !== gone.uuid))
      },
    },
  ]

  // ── On this Mac ──

  const threadsFile = threadsSettingsPathBlock(home)
  const inThreads = (name: string, key: keyof ThreadsSettingsBlock, label: string, kind: SettingKindBlock): FileSettingBlock => ({
    name: `threads.${name}`, page: 'projects', label, kind, file: threadsFile,
    read: () => readThreadsSettingsBlock(home)[key],
    write: async (value) => { writeThreadsSettingsBlock(checkThreadsSettingsBlock({ ...readThreadsSettingsBlock(home), [key]: value }, home), home) },
  })
  /** Checked by the rules the app itself keeps these with. */
  const asThreads = (key: keyof ThreadsSettingsBlock, says: string): SettingKindBlock => ({ type: 'text', says, check: value => checkThreadsSettingsBlock({ [key]: value }, home)[key] as string })

  const writePrefsFile = stateFile('vault-write-prefs.json')
  const mayWrite = (name: string, key: 'writeAiRaw' | 'writeAiActivity', label: string): FileSettingBlock => ({
    name, page: 'ai_activity', label, kind: onOff, file: writePrefsFile, needs: restart,
    read: () => { readObject(writePrefsFile); return readVaultWritePrefsFileBlock(writePrefsFile).vaults[vaultPrefKeyBlock(vaultRoot)]?.[key] ?? null },
    write: async (value) => { readObject(writePrefsFile); writeVaultWritePrefFileBlock(writePrefsFile, vaultRoot, { [key]: value as boolean }) },
  })

  const rootsFile = stateFile('ai-session-roots.json')
  const sessionRoot = (source: 'claude' | 'codex', label: string): FileSettingBlock => ({
    name: `activity.${source}Folder`, page: 'ai_activity', label, file: rootsFile, needs: 'opening Activity again',
    kind: { type: 'text', says: 'the full path of a folder, or default', check: value => (value === 'default' ? value : existingFolder(value, home)) },
    read: () => readObject(rootsFile)[source] ?? 'default',
    write: async (value) => { const { [source]: _old, ...rest } = readObject(rootsFile); await writeJson(rootsFile, value === 'default' ? rest : { ...rest, [source]: value }) },
  })

  const sourceFile = stateFile('source-config.json')
  const linkedFile = path.join(userData, 'linked-folders.json')
  const linked = (): LinkedFolderBlock[] => { const found = readJson(linkedFile) ?? []; if (!Array.isArray(found)) throw new Error(`${linkedFile} is not a list, so nothing was changed.`); return found as LinkedFolderBlock[] }
  const linkedSays = 'a JSON list of {"path":"/full/path","kind":"papers|code"}'

  /** Read by whatever runs the model; one that reads no such file goes on as it was. */
  const ofLocalModel = (name: string, label: string, get: (now: LocalModelControlBlock) => boolean, set: (on: boolean) => Partial<LocalModelControlBlock>): FileSettingBlock => ({
    name: `localModel.${name}`, page: 'ai', label, kind: onOff, file: localModelControlPathBlock(home),
    read: () => get(readLocalModelControlBlock(home)),
    write: async (value) => { await writeLocalModelControlBlock({ ...readLocalModelControlBlock(home), ...set(value as boolean) }, home) },
  })

  const sessionsFile = sessionDefaultsPathBlock(home)
  const ofNewSession = (name: keyof SessionDefaultsBlock, label: string): FileSettingBlock => ({
    name: `sessions.${name}`, page: 'ai', label, file: sessionsFile, needs: 'the next `thinkspc sessions new`',
    kind: SESSION_DEFAULT_KINDS_BLOCK[name],
    read: () => readObject(sessionsFile)[name] ?? '',
    write: async (value) => { await writeJson(sessionsFile, { ...readObject(sessionsFile), [name]: value }) },
  })

  const macSettings: FileSettingBlock[] = [
    ofLocalModel('run', 'Run the local model', now => now.mode === 'auto', on => ({ mode: on ? 'auto' : 'off' })),
    ofLocalModel('giveWay', 'Give way when the Mac is busy', now => now.giveWayWhenBusy, giveWayWhenBusy => ({ giveWayWhenBusy })),
    inThreads('repo', 'repo', 'Threads repo', asThreads('repo', 'owner/name of a private GitHub repository, or empty')),
    inThreads('person', 'person', 'What sessions call you', asThreads('person', 'one word')),
    inThreads('keepOff', 'keepOff', 'Projects that never go on GitHub', wordListKindBlock('projects, empty for none', item => item, 200)),
    inThreads('botFolder', 'botFolder', 'The bot’s folder', asThreads('botFolder', 'the full path of the folder with the bot\'s app.json and key.pem')),
    mayWrite('activity.screenTime', 'writeAiRaw', 'Screen Time history'),
    mayWrite('activity.dailySummaries', 'writeAiActivity', 'Daily summaries'),
    sessionRoot('claude', 'Sessions'),
    sessionRoot('codex', 'Sessions'),
    {
      name: 'files.linkedFolders', page: 'explorer', label: 'Linked folders', file: linkedFile, needs: pageAgain,
      kind: {
        type: 'json',
        says: linkedSays,
        check: value => list(value, linkedSays).map((raw) => {
          const folder = record(raw, 'folder')
          if (folder.kind !== 'papers' && folder.kind !== 'code') throw new Error('A linked folder is either papers or code.')
          const given = text(folder.path, 'A path')
          // One that is linked already stays as it is, also with its disk away.
          return linked().some(one => one.path === given && one.kind === folder.kind) ? { path: given, kind: folder.kind } : { path: fs.realpathSync(specificFolder(given, home)), kind: folder.kind }
        }),
      },
      read: () => linked().map(({ path: folder, kind }) => ({ path: folder, kind })),
      write: async (value) => {
        const before = linked()
        let next: LinkedFolderBlock[] = []
        for (const folder of value as Array<{ path: string; kind: 'papers' | 'code' }>) {
          const same = before.find(one => one.path === folder.path && one.kind === folder.kind)
          // Its id is in the person's notes and links, so it is kept.
          next = same ? [...next.filter(one => one.id !== same.id), same] : await addLinkedFolderBlock(next, folder.path, folder.kind, home)
        }
        await writeJson(linkedFile, next)
      },
    },
    {
      name: 'advanced.editMode', page: 'advanced', label: 'Change the app itself', kind: onOff, file: sourceFile, needs: restart,
      read: () => readObject(sourceFile).mode === 'live-source',
      write: async (value) => {
        const now = readObject(sourceFile)
        if (value === true && !now.sourcePath) throw new Error('Set advanced.sourceFolder first.')
        await writeJson(sourceFile, { ...now, mode: value ? 'live-source' : 'locked' })
      },
    },
    {
      name: 'advanced.sourceFolder', page: 'advanced', label: 'Change the app itself', file: sourceFile, needs: restart,
      kind: {
        type: 'text',
        says: 'the full path of a copy of the app\'s source, or none',
        check: (value) => {
          if (value === 'none') return value
          const folder = specificFolder(value, home)
          if (!fs.existsSync(path.join(folder, 'package.json')) && !fs.existsSync(path.join(folder, 'frontend', 'package.json'))) throw new Error(`${folder} is not a copy of the app's source: it has no package.json.`)
          return folder
        },
      },
      read: () => readObject(sourceFile).sourcePath ?? 'none',
      write: async (value) => { await writeJson(sourceFile, { ...readObject(sourceFile), sourcePath: value === 'none' ? null : value }) },
    },
    ofNewSession('model', 'Model of a session that is started'),
    ofNewSession('compactAt', 'When a session that is started compacts itself'),
  ]

  // ── On this Mac: profiles ──

  const profilesFile = stateFile('profiles.json')
  const rootFile = stateFile('vault-root.json')
  const defaultRoot = () => { const root = readObject(rootFile).vaultRoot; return typeof root === 'string' && root.trim() ? root.trim() : null }
  // Its name is worked out by the app from the Mac's account when nobody gave one.
  const registry = createProfileRegistryBlock({ file: () => profilesFile, defaultName: () => 'Main', defaultRoot })
  const profiles = (): ProfileRecordBlock[] => { readObject(profilesFile); return registry.list() }
  const PROFILE_FIELDS: Record<string, { label: string; kind: SettingKindBlock; read: (profile: ProfileRecordBlock) => unknown }> = {
    name: { label: 'Name', kind: textKindBlock('a name of up to 64 letters', 64, /\S/), read: profile => profile.name },
    colour: { label: 'Colour', kind: colour, read: profile => profile.accentColor ?? '' },
    icon: { label: 'Icon', kind: textKindBlock('an emoji, or empty for its first letter', 8, /^[^<>&"'`]*$/), read: profile => profile.icon ?? '' },
    folder: { label: 'Folder', kind: { type: 'text', says: 'the full path of a folder no other profile has', check: value => specificFolder(value, home) }, read: profile => registry.rootOf(profile) },
  }
  function profileSetting(id: string, field: string): FileSettingBlock | null {
    const known = Object.prototype.hasOwnProperty.call(PROFILE_FIELDS, field) ? PROFILE_FIELDS[field] : undefined
    if (!known) return null
    const find = () => { const profile = profiles().find(one => one.id === id); if (!profile) throw new Error(`There is no profile "${id}".`); return profile }
    const isDefaultFolder = field === 'folder' && id === DEFAULT_PROFILE_ID_BLOCK
    return {
      name: `profiles.${id}.${field}`, page: field === 'folder' ? 'folder' : 'space_profiles', label: known.label, kind: known.kind, file: isDefaultFolder ? rootFile : profilesFile, needs: restart,
      read: () => known.read(find()),
      write: async (value) => {
        find()
        if (isDefaultFolder) {
          registry.assertFree(value as string, id)
          await writeJson(rootFile, { ...readObject(rootFile), vaultRoot: value })
        } else {
          registry.update(id, field === 'folder' ? { vaultRoot: value as string } : field === 'name' ? { name: value as string } : field === 'colour' ? { accentColor: (value as string) || null } : { icon: (value as string) || null })
        }
      },
    }
  }
  const newProfileSays = 'JSON {"name","folder","colour"?,"icon"?}'
  const newProfile: FileSettingBlock = {
    name: 'profiles.new', page: 'space_profiles', label: 'Add profile', file: profilesFile, needs: restart,
    kind: {
      type: 'json',
      says: newProfileSays,
      check: (value) => {
        const given = record(value, 'profile')
        for (const field of Object.keys(given)) if (!Object.prototype.hasOwnProperty.call(PROFILE_FIELDS, field)) throw new Error(`A profile has no ${field}. It takes ${newProfileSays}.`)
        if (given.name === undefined || given.folder === undefined) throw new Error(`It takes ${newProfileSays}.`)
        return Object.fromEntries(Object.entries(given).map(([field, asked]) => [field, checkSettingValueBlock(PROFILE_FIELDS[field].kind, asked)]))
      },
    },
    write: async (value) => {
      const { name, folder, colour: accent, icon } = value as Record<string, string>
      profiles()
      registry.create({ name, vaultRoot: folder, accentColor: accent || null, icon: icon || null })
    },
  }

  /** `projects.<key>.<field>`: a key may hold dots, a field does not. */
  function parted(name: string): FileSettingBlock | null {
    const [group] = name.split('.', 1)
    const last = name.lastIndexOf('.')
    if (last <= group.length) return null
    const middle = name.slice(group.length + 1, last)
    const field = name.slice(last + 1)
    if (group === 'tabs') return tabSetting(middle, field)
    if (group === 'projects') return projectSetting(middle, field)
    return group === 'profiles' ? profileSetting(middle, field) : null
  }
  const plain = [...vaultSettings, ...macSettings, ...projectActions, newProfile]

  return {
    find: (name: string): FileSettingBlock | null => plain.find(setting => setting.name === name) ?? parted(name),
    /** Every one there is now: also each project's, tab's and profile's. A file that cannot be read is said by its own settings, and hides no other. */
    all: (): FileSettingBlock[] => {
      const each = (names: () => string[], fields: readonly string[], make: (name: string, field: string) => FileSettingBlock | null) => {
        let found: string[]
        try { found = names() } catch { found = [] }
        return found.flatMap(name => fields.flatMap(field => make(name, field) ?? []))
      }
      return [
        ...plain,
        ...each(() => projects().map(project => project.key || project.uuid), Object.keys(PROJECT_FIELDS), projectSetting),
        ...each(tabIds, TAB_FIELDS, tabSetting),
        ...each(() => profiles().map(profile => profile.id), Object.keys(PROFILE_FIELDS), profileSetting),
      ]
    },
    profiles,
    rootOf: registry.rootOf,
  }
}
