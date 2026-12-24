// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { homeIsCanvasBlock, readHomePageChoiceBlock, setHomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'

describe('homePageSettingBlock', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to automatic: canvas in the Mac app, dashboard elsewhere', () => {
    expect(readHomePageChoiceBlock()).toBe('auto')
    expect(homeIsCanvasBlock('auto', true)).toBe(true)
    expect(homeIsCanvasBlock('auto', false)).toBe(false)
  })

  it('a chosen page wins on every device', () => {
    expect(homeIsCanvasBlock('canvas', false)).toBe(true)
    expect(homeIsCanvasBlock('dashboard', true)).toBe(false)
  })

  it('keeps the choice and ignores unknown stored values', () => {
    setHomePageChoiceBlock('canvas')
    expect(readHomePageChoiceBlock()).toBe('canvas')
    localStorage.setItem('ltm-home-page-choice', 'nonsense')
    expect(readHomePageChoiceBlock()).toBe('auto')
  })
})
