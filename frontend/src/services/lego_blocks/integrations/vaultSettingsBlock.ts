// The settings kept in the vault, which every device has: ui.json, and the files of the Feed, the web cards and the person.
import * as path from 'node:path'
import { checkHexColourBlock, textKindBlock, wordListKindBlock, type SettingKindBlock } from '../../../../electron/src/lego_blocks/settingValueBlock'
import { generateFeedIdBlock, generateGroupIdBlock, normalizeRssFeedPreferencesBlock } from '../units/rssFeedBlock'
import { SELECTION_STYLES_BLOCK } from '../units/selectionStyleBlock'
import { USER_PROFILE_FILE_PATH_BLOCK, applyUserProfilePatchBlock, getDefaultUserProfileBlock, hasUserNameBlock, sanitizeUserProfileBlock, type UserProfilePatchBlock } from '../units/userProfileBlock'
import { tidyFolderListBlock } from '../units/vaultSyncExclusionsBlock'
import { normalizeExplorerFolderColorPreferencesBlock, normalizeGithubSourceReposPreferenceBlock, normalizeMoonSceneMessagesPreferenceBlock, normalizeVaultUiPreferencesBlock, type AiActivityRoamingPrefsBlock, type VaultUiPreferencesBlock } from '../units/vaultUiPreferencesBlock'
import { buildWebSitePartitionBlock, generateWebSiteGroupIdBlock, generateWebSiteIdBlock } from '../units/webSiteBlock'
import {
  NEEDS_PAGE_AGAIN_BLOCK,
  ON_OFF_KIND_BLOCK,
  PREFERENCES_FOLDER_BLOCK,
  checkListBlock,
  checkOwnIdBlock,
  checkRecordBlock,
  checkTextBlock,
  checkUniqueIdsBlock,
  checkWebAddressBlock,
  readJsonFileBlock,
  readObjectFileBlock,
  tidiedListKindBlock,
  writeJsonFileBlock,
  type FileSettingBlock,
} from './settingFileBlock'

function uiSettingsBlock(vaultRoot: string): FileSettingBlock[] {
  const uiFile = path.join(vaultRoot, `${PREFERENCES_FOLDER_BLOCK}/ui.json`)
  const ui = (): VaultUiPreferencesBlock => normalizeVaultUiPreferencesBlock(readJsonFileBlock(uiFile))
  const inUi = (name: string, page: string, label: string, kind: SettingKindBlock, read: (now: VaultUiPreferencesBlock) => unknown, change: (value: never, now: VaultUiPreferencesBlock) => object): FileSettingBlock => ({
    name, page, label, kind, file: uiFile,
    read: () => read(ui()),
    write: async (value) => { await writeJsonFileBlock(uiFile, { ...readObjectFileBlock(uiFile), ...change(value as never, ui()) }) },
  })
  const activity = (patch: Partial<AiActivityRoamingPrefsBlock>, now: VaultUiPreferencesBlock) => ({ aiActivityPrefs: { ...now.aiActivityPrefs, ...patch } })
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

  return [
    inUi('appearance.selectionColour', 'appearance', 'Selection colour', { type: 'text', says: 'system, or a colour #rrggbb', check: value => (value === 'system' ? value : checkHexColourBlock(value)) },
      now => now.explorerSelectedColor, (value: string) => ({ explorerSelectedColor: value, explorerSelectedColorPicked: value !== 'system' })),
    inUi('appearance.selectionStyle', 'appearance', 'Selection style', { type: 'choice', values: SELECTION_STYLES_BLOCK.map(style => style.id) }, now => now.selectionStyle, (value: string) => ({ selectionStyle: value })),
    inUi('files.icons', 'explorer', 'Icons', { type: 'choice', values: ['outline', 'filled'] }, now => now.explorerIconStyle, (value: string) => ({ explorerIconStyle: value })),
    inUi('files.folderColours', 'explorer', 'Folder colours',
      tidiedListKindBlock('a JSON list of {"folderPath":"areas/health","color":"#rrggbb","includeDescendants":true}', 'Rule', normalizeExplorerFolderColorPreferencesBlock),
      now => now.explorerFolderColorRules, (value: unknown) => ({ explorerFolderColorRules: value })),
    inUi('home.animations', 'home', 'Play little animations', ON_OFF_KIND_BLOCK, now => now.moonSceneIdleAnimationsEnabled, (value: boolean) => ({ moonSceneIdleAnimationsEnabled: value })),
    inUi('home.messages', 'home', 'Messages',
      tidiedListKindBlock('a JSON list of {"speaker":"astronaut|clawd","text","startTime":"HH:MM","endTime":"HH:MM","animation","enabled"}', 'Message', normalizeMoonSceneMessagesPreferenceBlock),
      now => now.moonSceneMessages, (value: unknown) => ({ moonSceneMessages: value })),
    inUi('activity.calendar', 'ai_activity', 'Calendar', { type: 'choice', values: ['weeks', 'dates', 'sets'] },
      ({ aiActivityPrefs: { setMode, calendarMode } }) => (setMode === null && calendarMode === null ? null : setMode ? 'sets' : calendarMode ? 'dates' : 'weeks'),
      (value: string, now) => activity({ setMode: value === 'sets', calendarMode: value === 'dates' }, now)),
    inUi('activity.resetDays', 'ai_activity', 'Mark the day Claude’s limit resets', {
      type: 'json',
      says: 'a JSON list of weekdays, 0 (Sunday) to 6 (Saturday)',
      check: (value) => {
        const days = checkListBlock(value, 'a JSON list of weekdays, 0 (Sunday) to 6 (Saturday)')
        if (days.some(day => !Number.isInteger(day) || (day as number) < 0 || (day as number) > 6)) throw new Error('A weekday is 0 (Sunday) to 6 (Saturday).')
        return [...new Set(days as number[])].sort((a, b) => a - b)
      },
    }, now => now.aiActivityPrefs.restDays, (value: number[], now) => activity({ restDays: value }, now)),
    inUi('activity.agentOpenings', 'ai_activity', 'Count as an agent’s', wordListKindBlock('first words that mark a session as an agent\'s'), now => now.aiActivityPrefs.spawnPatterns, (value: string[], now) => activity({ spawnPatterns: value }, now)),
    inUi('activity.leftOut', 'ai_activity', 'Files left out of activity', wordListKindBlock('folders in the vault'), now => now.fileActivityIgnoredPaths, (value: string[]) => ({ fileActivityIgnoredPaths: value })),
    inUi('folder.notIndexed', 'folder', 'Folders left out of search', FOLDER_LIST_KIND, now => now.foldersNotIndexed, (value: string[]) => ({ foldersNotIndexed: value })),
    inUi('folder.hidden', 'folder', 'Hidden folders', FOLDER_LIST_KIND, now => now.foldersHidden, (value: string[]) => ({ foldersHidden: value })),
    inUi('ai.titles', 'ai', 'Session titles and day summaries', ON_OFF_KIND_BLOCK, now => now.aiActivityPrefs.aiTitlesEnabled, (value: boolean, now) => activity({ aiTitlesEnabled: value }, now)),
    inUi('accounts.githubRepos', 'accounts', 'GitHub',
      tidiedListKindBlock('a JSON list of {"owner","repo","branch"}', 'Repo', normalizeGithubSourceReposPreferenceBlock),
      now => now.githubSourceRepos, (value: unknown) => ({ githubSourceRepos: value })),
    inUi('advanced.readTimes', 'advanced', 'Read the folder again at set times', {
      type: 'json',
      says: 'a JSON list of times "HH:MM", empty for never',
      check: (value) => {
        const times = checkListBlock(value, 'a JSON list of times "HH:MM", empty for never')
        if (times.some(time => typeof time !== 'string' || !HHMM.test(time))) throw new Error('A time is written HH:MM, from 00:00 to 23:59.')
        return [...new Set(times as string[])].sort()
      },
    }, ({ schedulerTasks }) => { const task = schedulerTasks.find(one => one.action === 'vault_sync'); return task?.enabled ? task.timesOfDay : [] },
    (value: string[], { schedulerTasks }) => {
      const task = schedulerTasks.find(one => one.action === 'vault_sync') ?? { id: 'vault-sync', action: 'vault_sync', enabled: false, timesOfDay: ['03:00'] }
      return { schedulerTasks: [{ ...task, enabled: value.length > 0, timesOfDay: value.length > 0 ? value : task.timesOfDay }, ...schedulerTasks.filter(one => one.action !== 'vault_sync')] }
    }),
  ]
}

/** Those in files of their own. */
function ownFileSettingsBlock(vaultRoot: string): FileSettingBlock[] {
  const vaultFile = (relative: string) => path.join(vaultRoot, relative)

  const feedsFile = vaultFile(`${PREFERENCES_FOLDER_BLOCK}/rss-feeds.json`)
  const feeds = () => normalizeRssFeedPreferencesBlock(readJsonFileBlock(feedsFile))
  const inFeeds = (name: string, label: string, key: 'feeds' | 'groups' | 'presetTags', kind: SettingKindBlock): FileSettingBlock => ({
    name, page: 'rss', label, kind, file: feedsFile, needs: 'opening the Feed again',
    read: () => feeds()[key],
    write: async (value) => {
      const found = readJsonFileBlock(feedsFile)
      await writeJsonFileBlock(feedsFile, { ...(found && !Array.isArray(found) ? found : {}), ...feeds(), [key]: value })
    },
  })
  const feedListSays = 'a JSON list of {"url","title","groupId"?,"inMergedViews"?:"show|readable|hidden","trust"?:"high|normal|low"}; leave out id for a new one'
  const groupListSays = 'a JSON list of {"name","parentGroupId"?}; leave out id for a new one'
  const checkGroups = (value: unknown, makeId: () => string) => {
    const groups = checkUniqueIdsBlock(checkListBlock(value, groupListSays).map((raw) => {
      const group = checkRecordBlock(raw, 'group')
      return { ...group, id: checkOwnIdBlock(group.id, makeId), name: checkTextBlock(group.name, 'A group\'s name', 200), parentGroupId: (group.parentGroupId ?? null) as string | null }
    }))
    for (const group of groups) if (group.parentGroupId !== null && !groups.some(one => one.id === group.parentGroupId && one.id !== group.id)) throw new Error(`"${group.name}" is in a group that is not in the list.`)
    return groups
  }

  const sitesFile = vaultFile(`${PREFERENCES_FOLDER_BLOCK}/web-sites.json`)
  const sites = () => { const found = readObjectFileBlock(sitesFile); return { bookmarks: (found.bookmarks ?? []) as Array<Record<string, unknown>>, groups: (found.groups ?? []) as unknown[] } }
  const siteSays = 'a JSON list of {"name","url","groupId"?}; leave out id for a new one'

  const profileFile = vaultFile(USER_PROFILE_FILE_PATH_BLOCK)
  const person = () => { const found = readJsonFileBlock(profileFile); return found ? sanitizeUserProfileBlock(found as object) : getDefaultUserProfileBlock() }
  const inProfile = (name: string, label: string, kind: SettingKindBlock, read: () => unknown, change: (value: never) => UserProfilePatchBlock): FileSettingBlock => ({
    name, page: 'profile', label, kind, file: profileFile, read,
    write: async (value) => { await writeJsonFileBlock(profileFile, { ...readObjectFileBlock(profileFile), ...applyUserProfilePatchBlock(person(), change(value as never)) }) },
  })

  return [
    inProfile('you.name', 'Name', textKindBlock('a name of up to 72 letters', 72, /\S/), () => (hasUserNameBlock(person()) ? person().name : null), (name: string) => ({ name })),
    inProfile('you.symbol', 'Symbol', { type: 'text', says: 'one or two letters, or an emoji', check: (value) => { if (!value || Array.from(value).length > 2) throw new Error('It takes one or two letters, or an emoji.'); return value } }, () => person().symbol, (symbol: string) => ({ symbol })),
    inProfile('you.memories', 'What AI knows about you', wordListKindBlock('lines, each up to 600 letters', (line) => { if (line.length > 600) throw new Error('A line is up to 600 letters.'); return line }, 200), () => person().memories, (memories: string[]) => ({ memories })),
    inFeeds('feed.sources', 'What you follow', 'feeds', {
      type: 'json',
      says: feedListSays,
      check: value => checkUniqueIdsBlock(checkListBlock(value, feedListSays).map((raw) => {
        const feed = checkRecordBlock(raw, 'feed')
        if (feed.inMergedViews !== undefined && !['show', 'readable', 'hidden'].includes(feed.inMergedViews as string)) throw new Error('inMergedViews is show, readable or hidden.')
        if (feed.trust !== undefined && !['high', 'normal', 'low'].includes(feed.trust as string)) throw new Error('trust is high, normal or low.')
        const url = checkWebAddressBlock(feed.url)
        return { ...feed, id: checkOwnIdBlock(feed.id, generateFeedIdBlock), url, title: checkTextBlock(feed.title ?? new URL(url).hostname, 'A title', 300) }
      })),
    }),
    inFeeds('feed.groups', 'New group', 'groups', { type: 'json', says: groupListSays, check: value => checkGroups(value, generateGroupIdBlock) }),
    inFeeds('feed.tags', 'Quick tags', 'presetTags', wordListKindBlock('tags')),
    {
      name: 'home.sites', page: 'home', label: 'Web card sites', file: sitesFile, needs: NEEDS_PAGE_AGAIN_BLOCK,
      kind: {
        type: 'json',
        says: siteSays,
        check: value => checkUniqueIdsBlock(checkListBlock(value, siteSays).map((raw) => {
          const site = checkRecordBlock(raw, 'site')
          const url = checkWebAddressBlock(site.url)
          const id = checkOwnIdBlock(site.id, generateWebSiteIdBlock)
          // Where its sign-in is kept follows from the id; it is never another site's or the app's own.
          return { id, name: checkTextBlock(site.name ?? new URL(url).hostname, 'A name', 300), url, partition: buildWebSitePartitionBlock(id), groupId: (site.groupId ?? null) as string | null }
        })),
      },
      read: () => sites().bookmarks,
      write: async (value) => { await writeJsonFileBlock(sitesFile, { ...readObjectFileBlock(sitesFile), groups: sites().groups, bookmarks: value }) },
    },
    {
      name: 'home.siteGroups', page: 'home', label: 'Web card sites', file: sitesFile, needs: NEEDS_PAGE_AGAIN_BLOCK,
      kind: { type: 'json', says: groupListSays, check: value => checkGroups(value, generateWebSiteGroupIdBlock) },
      read: () => sites().groups,
      write: async (value) => { await writeJsonFileBlock(sitesFile, { ...readObjectFileBlock(sitesFile), bookmarks: sites().bookmarks, groups: value }) },
    },
  ]
}

const FOLDER_LIST_KIND = wordListKindBlock('folders in the vault, such as code/old-app', (folder) => {
  const [tidy] = tidyFolderListBlock([folder])
  if (!tidy) throw new Error('Name a folder inside the vault, such as code/old-app.')
  return tidy
})

export const vaultSettingsBlock = (vaultRoot: string): FileSettingBlock[] => [...uiSettingsBlock(vaultRoot), ...ownFileSettingsBlock(vaultRoot)]
