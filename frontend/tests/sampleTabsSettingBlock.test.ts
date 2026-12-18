import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { areSampleTabsShownBlock, setSampleTabsShownBlock } from '@/services/lego_blocks/units/sampleTabsSettingBlock'

// The sample tabs are hidden on every build, the dev server included, until the person turns them on.
describe('sample tabs setting', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is off until chosen', () => {
    expect(areSampleTabsShownBlock()).toBe(false)
  })

  it('follows the choice once made', () => {
    setSampleTabsShownBlock(true)
    expect(areSampleTabsShownBlock()).toBe(true)
    setSampleTabsShownBlock(false)
    expect(areSampleTabsShownBlock()).toBe(false)
  })

  it('reads anything else it finds stored as off', () => {
    localStorage.setItem('ltm-sample-tabs-shown', 'maybe')
    expect(areSampleTabsShownBlock()).toBe(false)
  })
})
