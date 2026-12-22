// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { currentAddressBlock, registerMovedAddressBlock, resetMovedAddressesBlock } from '@/services/lego_blocks/units/movedAddressesBlock'
import { getNavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

afterEach(() => { resetMovedAddressesBlock(); localStorage.clear() })

describe('a page that has moved', () => {
  it('keeps the rest of the address, and leaves every other page alone', () => {
    registerMovedAddressBlock('/old', '/tab/new')
    expect(currentAddressBlock('/old')).toBe('/tab/new')
    expect(currentAddressBlock('/old?view=a&x=%2Fold#part')).toBe('/tab/new?view=a&x=%2Fold#part')
    expect(currentAddressBlock('/older')).toBe('/older')
    expect(currentAddressBlock('/')).toBe('/')
  })

  it('keeps its place on the rail, and stays hidden if it was', () => {
    registerMovedAddressBlock('/old', '/tab/new')
    localStorage.setItem(STORAGE_KEYS.navRailPrefs, JSON.stringify({ order: ['/reading', '/old', '/tab/new'], hidden: ['/old'], homePosition: 'top', seedVersion: 99 }))
    expect(getNavRailPrefsBlock()).toMatchObject({ order: ['/reading', '/tab/new'], hidden: ['/tab/new'] })
  })
})
