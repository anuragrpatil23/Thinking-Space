import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS_PAGE_BLOCK,
  SETTINGS_PAGE_GROUPS_BLOCK,
  SETTINGS_SEARCH_ENTRIES_BLOCK,
  findSettingsPageBlock,
  resolveSettingsPageBlock,
  searchSettingsBlock,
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

  it.each([
    ['api key', 'accounts'],
    ['google docs', 'accounts'],
    ['font size', 'writing'],
    ['dark mode', 'appearance'],
    ['vault folder', 'folder'],
    ['workspace profiles', 'space_profiles'],
    ['rss', 'rss'],
    ['clear cache', 'advanced'],
  ])('finds "%s" on %s', (words, page) => {
    expect(searchSettingsBlock(words).map(entry => entry.page)).toContain(page)
  })
})
