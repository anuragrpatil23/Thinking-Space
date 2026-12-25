// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PAGE_SECRETS_BLOCK, PAGE_SETTINGS_BLOCK } from '../electron/src/lego_blocks/pageSettingsCatalogBlock'
import { checkSettingValueBlock } from '../electron/src/lego_blocks/settingValueBlock'
import { SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK } from '@/services/lego_blocks/units/settingsQueueApiBlock'
import { REGION_FORMAT_CHOICES_BLOCK } from '@/services/lego_blocks/units/regionFormatBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/services/lego_blocks/units/uiThemeBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { PAGE_SETTING_ACCESS_ORCH, followSettingsOfOtherWindowsOrch, keepSettingsInStepOrch, takeWaitingSettingsOrch } from '@/services/orchestrators/pageSettingsOrch'

const flush = () => new Promise(resolve => { setTimeout(resolve, 0) })
const setApi = (api: object) => { (window as { electronAPI?: unknown }).electronAPI = api }

/** Two values each may have, so that setting one is seen to change it. */
const SAMPLES: Record<string, [unknown, unknown]> = {
  'writing.textSize': [14, 20],
  'writing.noteWidth': [600, 900],
  'activity.focusHours': [2.25, 6],
  'activity.dayHours': [8, 10.5],
  'feed.keepDays': [7, 45],
  'ai.readTokens': [8000, 33333],
  'rail.order': [['/reading', '/settings'], []],
  'rail.hidden': [['/reading'], []],
  'activity.savedFolders': [['a/b/'], ['c/']],
  'activity.projectNames': [{ rules: [{ id: 'r', mode: 'exact', match: 'x', output: 'y', enabled: true }], colors: { y: '#112233' } }, { rules: [], colors: {} }],
  'ai.model': ['claude/some-model', 'openai-codex'],
  'ai.model.editing': ['claude/a/b', 'same'],
  'ai.model.newNotes': ['azure-gpt', 'same'],
  'ai.model.suggested': ['opensource-ai/x', 'same'],
  'tabs.notFetching': [['one'], []],
  'tabs.examples': [['example-interviews'], []],
}

beforeEach(() => { localStorage.clear(); setApi({}) })

describe('the settings the page keeps, changed from outside', () => {
  it('are the same names in the list main has and in the page', () => {
    expect(Object.keys(PAGE_SETTING_ACCESS_ORCH).sort()).toEqual(Object.keys(PAGE_SETTINGS_BLOCK).sort())
  })

  it('offer the choices the app offers', () => {
    const values = (name: string) => { const { kind } = PAGE_SETTINGS_BLOCK[name]; return kind.type === 'choice' ? [...kind.values].sort() : [] }
    expect(values('appearance.theme')).toEqual(UI_THEME_OPTIONS_BLOCK.map(option => option.id).sort())
    expect(values('appearance.mode')).toEqual(UI_COLOR_MODE_OPTIONS_BLOCK.map(option => option.id).sort())
    expect(values('appearance.region')).toEqual(REGION_FORMAT_CHOICES_BLOCK.map(option => option.id).sort())
  })

  it.each(Object.keys(PAGE_SETTINGS_BLOCK))('%s is set as Settings sets it, and reads back the same', (name) => {
    const { kind } = PAGE_SETTINGS_BLOCK[name]
    const samples = SAMPLES[name] ?? (kind.type === 'switch' ? [true, false] : kind.type === 'choice' ? kind.values : [])
    expect(samples.length).toBeGreaterThan(1)
    for (const value of samples) {
      expect(checkSettingValueBlock(kind, value)).toEqual(value)
      PAGE_SETTING_ACCESS_ORCH[name].write(value as never)
      expect(PAGE_SETTING_ACCESS_ORCH[name].read()).toEqual(value)
    }
  })

  it('are taken at the start, in order, and only then said to be done', () => {
    const done = vi.fn(async (_id: string, _problem?: string) => {
      expect(localStorage.getItem(STORAGE_KEYS.appTheme)).not.toBeNull()
    })
    setApi({ settingsQueueDone: done, settingsQueueWaiting: () => [{ id: '1', name: 'appearance.theme', value: 'ink' }, { id: '2', name: 'appearance.theme', value: 'kraft' }, { id: '3', name: '@reread' }] })
    takeWaitingSettingsOrch()
    expect(localStorage.getItem(STORAGE_KEYS.appTheme)).toBe('kraft')
    expect(done.mock.calls.map(([id, problem]) => [id, problem])).toEqual([['1', undefined], ['2', undefined], ['3', undefined]])
  })

  it('say why when the page would not keep one', () => {
    const done = vi.fn(async () => undefined)
    setApi({ settingsQueueDone: done, settingsQueueWaiting: () => [{ id: '1', name: 'appearance.theme', value: 'plaid' }] })
    takeWaitingSettingsOrch()
    expect(done).toHaveBeenCalledWith('1', 'The app kept "classic" instead.')
  })

  it('reach an open page, which draws them again and says what is set now', async () => {
    let offer: (changes: unknown) => void = () => undefined
    const now = vi.fn(async (_now: { values: Record<string, unknown>; secrets: Record<string, boolean> }) => undefined)
    const done = vi.fn(async () => undefined)
    setApi({ settingsQueueDone: done, settingsQueueNow: now, onSettingsQueueChanges: (handler: typeof offer) => { offer = handler; return () => undefined } })
    localStorage.setItem(STORAGE_KEYS.aiKeysStatus, JSON.stringify({ codexSignIn: true, note: 'never-said' }))
    const reread = vi.fn(async () => undefined)
    const again = vi.fn()
    window.addEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, again)
    const stop = keepSettingsInStepOrch(reread)
    expect(now).toHaveBeenCalledTimes(1)

    offer([{ id: '1', name: 'writing.textSize', value: 20 }])
    expect(again).toHaveBeenCalledTimes(1)
    expect(now.mock.calls[1][0].values['writing.textSize']).toBe(20)
    expect(reread).not.toHaveBeenCalled()

    offer([{ id: '2', name: '@reread' }])
    await flush()
    expect(reread).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenLastCalledWith('2')

    // Of a secret only yes or no, and nothing the page has beyond the list.
    const said = now.mock.calls[1][0]
    expect(said.secrets['secrets.codexSignIn']).toBe(true)
    expect(Object.keys(said.secrets).sort()).toEqual([...PAGE_SECRETS_BLOCK].sort())
    expect(JSON.stringify(said)).not.toContain('never-said')
    stop()
    window.removeEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, again)
  })
})

describe('a setting changed in another window', () => {
  // What another window writes arrives here as it is in storage, with an event and nothing else.
  const otherWindow = (key: string, value: unknown) => {
    localStorage.setItem(key, JSON.stringify(value))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  }

  it('is told to whoever shows it, once for several, and not for what is no setting', async () => {
    const told = vi.fn()
    window.addEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, told)
    const stop = followSettingsOfOtherWindowsOrch()
    otherWindow('something-else', 1)
    await new Promise(resolve => { setTimeout(resolve, 80) })
    expect(told).not.toHaveBeenCalled()
    otherWindow(STORAGE_KEYS.navRailPrefs, { hidden: ['/reading'] })
    otherWindow(STORAGE_KEYS.markdownEditorSettings, { documentFontFamily: 'serif' })
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1))
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.navRailPrefs)!)).toEqual({ hidden: ['/reading'] })
    stop()
    window.removeEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, told)
  })

  it('is told also when it only puts back what this window has changed', async () => {
    const told = vi.fn()
    window.addEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, told)
    const stop = followSettingsOfOtherWindowsOrch()
    // Changed here; then the person goes to the other window and undoes it there.
    localStorage.setItem(STORAGE_KEYS.markdownEditorSettings, JSON.stringify({ documentFontFamily: 'mono' }))
    window.dispatchEvent(new Event('blur'))
    otherWindow(STORAGE_KEYS.markdownEditorSettings, {})
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1))
    stop()
    window.removeEventListener(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, told)
  })
})
