import { describe, expect, it } from 'vitest'
import { firstNameOfAccountBlock } from '../electron/src/lego_blocks/accountNameBlock'
import {
  applyUserProfilePatchBlock,
  getDefaultUserProfileBlock,
  shownUserProfileBlock,
} from '@/services/lego_blocks/units/userProfileBlock'

const unsaid = getDefaultUserProfileBlock()

describe('the name shown before anyone types one', () => {
  it('is the first name on the Mac account, with its initial', () => {
    expect(shownUserProfileBlock(unsaid, 'Mira')).toEqual({ name: 'Mira', symbol: 'M' })
  })

  it('is no name at all where the device gives none', () => {
    expect(shownUserProfileBlock(unsaid, null)).toEqual({ name: null, symbol: '' })
  })

  it('never replaces a typed name or a chosen symbol', () => {
    const typed = applyUserProfilePatchBlock(unsaid, { name: 'Sol' })
    expect(shownUserProfileBlock(typed, 'Mira')).toEqual({ name: 'Sol', symbol: 'S' })
    const symbolOnly = applyUserProfilePatchBlock(unsaid, { symbol: '*' })
    expect(shownUserProfileBlock(symbolOnly, 'Mira')).toEqual({ name: 'Mira', symbol: '*' })
  })
})

describe('the symbol when the name changes', () => {
  it('follows when it was only the old initial', () => {
    expect(applyUserProfilePatchBlock(unsaid, { name: 'Sol' }).symbol).toBe('S')
  })

  it('stays when the person chose it', () => {
    const chosen = applyUserProfilePatchBlock(unsaid, { name: 'Sol', symbol: '*' })
    expect(applyUserProfilePatchBlock(chosen, { name: 'Mira' }).symbol).toBe('*')
  })
})

describe('firstNameOfAccountBlock', () => {
  it('takes the first word of the full name', () => {
    expect(firstNameOfAccountBlock('Mira Quill\n', 'mquill')).toBe('Mira')
    expect(firstNameOfAccountBlock('Zoë', 'zoe')).toBe('Zoë')
  })

  it('gives nothing when it is not a name', () => {
    for (const [full, login] of [['', 'a'], ['mquill', 'mquill'], ['user2', 'x'], ['(null)', 'x']]) {
      expect(firstNameOfAccountBlock(full, login)).toBeNull()
    }
  })
})
