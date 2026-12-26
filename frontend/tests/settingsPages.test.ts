import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS_PAGE_BLOCK,
  SETTINGS_PAGE_GROUPS_BLOCK,
  SETTINGS_SEARCH_ENTRIES_BLOCK,
  findSettingsPageBlock,
  resolveSettingsPageBlock,
  searchSettingsBlock,
  tabAccountsSearchEntryBlock,
} from '@/components/lego_blocks/units/settingsPagesBlock'

describe('Settings pages', () => {
  it('keeps every old link on the page its setting moved to', () => {
    const moved: Record<string, string> = {
      theme: 'appearance',
      moon_scene: 'home',
      web_bookmarks: 'home',
      activity: 'ai_activity',
      google_docs_sheets: 'accounts',
      'google-docs-sheets': 'accounts',
      ai_connections: 'accounts',
      vault: 'folder',
      sync: 'folder',
      scheduler: 'advanced',
      cache: 'advanced',
      developer: 'advanced',
      workspace_profiles: 'space_profiles',
    }
    for (const [old, page] of Object.entries(moved)) expect(resolveSettingsPageBlock(old), old).toBe(page)
  })

  it('opens every page by its own id, and the default for an unknown one', () => {
    for (const page of SETTINGS_PAGE_GROUPS_BLOCK.flatMap(group => group.pages)) {
      expect(resolveSettingsPageBlock(page.id)).toBe(page.id)
    }
    expect(resolveSettingsPageBlock('no-such-page')).toBe(DEFAULT_SETTINGS_PAGE_BLOCK)
    expect(resolveSettingsPageBlock('tab:anything')).toBe('tab:anything')
  })

  it('points every search entry at a page that exists', () => {
    for (const entry of SETTINGS_SEARCH_ENTRIES_BLOCK) expect(findSettingsPageBlock(entry.page), entry.label).toBeDefined()
  })

  it('gives every search entry a row to light, in the words the page uses', () => {
    const root = join(__dirname, '../src/components')
    const pages = ['orchestrators', 'lego_blocks/integrations'].flatMap(folder => readdirSync(join(root, folder))
      .filter(name => /Settings|Connection/.test(name) && name.endsWith('.tsx'))
      .map(name => readFileSync(join(root, folder, name), 'utf-8')))
      // The rows of This Mac get their words here
      .concat(readFileSync(join(root, '../services/lego_blocks/units/thisMacWordsBlock.ts'), 'utf-8')).join('\n')
    const missing = SETTINGS_SEARCH_ENTRIES_BLOCK.filter(entry => !pages.includes(entry.label)).map(entry => `${entry.page}: ${entry.label}`)
    expect(missing).toEqual([])
  })

  it.each([
    ['api key', 'accounts'],
    ['font size', 'writing'],
    ['dark mode', 'appearance'],
    ['vault folder', 'folder'],
    ['workspace profiles', 'space_profiles'],
    ['rss', 'rss'],
    ['clear cache', 'advanced'],
  ])('finds "%s" on %s', (words, page) => {
    expect(searchSettingsBlock(words).map(entry => entry.page)).toContain(page)
  })

  it('names the place of the tabs’ keys once, however many tabs have any', () => {
    const tabs = [{ label: 'Weather', accounts: {} }, { label: 'Statements', description: 'Bank files', accounts: {} }, { label: 'Plants' }]
    for (const query of ['key', 'weather', 'bank']) {
      const found = searchSettingsBlock(query, tabAccountsSearchEntryBlock(tabs)).filter(entry => entry.label === 'Used by your tabs')
      expect(found, query).toHaveLength(1)
    }
    expect(tabAccountsSearchEntryBlock([{ label: 'Plants' }])).toEqual([])
  })
})
