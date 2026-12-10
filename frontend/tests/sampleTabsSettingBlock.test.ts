import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { areSampleTabsShownBlock, setSampleTabsShownBlock } from '@/services/lego_blocks/units/sampleTabsSettingBlock'

// The sample tabs follow the kind of build (dev server: shown; installed app:
// hidden) until the person chooses, and then follow the choice on either.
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

  it('follows the build until chosen', () => {
    expect(areSampleTabsShownBlock(true)).toBe(true)
    expect(areSampleTabsShownBlock(false)).toBe(false)
  })

  it('follows the choice on either build once made', () => {
    setSampleTabsShownBlock(true)
    expect(areSampleTabsShownBlock(false)).toBe(true)
    setSampleTabsShownBlock(false)
    expect(areSampleTabsShownBlock(true)).toBe(false)
  })

  it('reads anything else it finds stored as "not chosen"', () => {
    localStorage.setItem('ltm-sample-tabs-shown', 'maybe')
    expect(areSampleTabsShownBlock(true)).toBe(true)
    expect(areSampleTabsShownBlock(false)).toBe(false)
  })
})
