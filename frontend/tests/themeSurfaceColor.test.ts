import { describe, expect, it } from 'vitest'
import { rgbToHexColorBlock } from '@/components/lego_blocks/hooks/shared/useThemeSurfaceColorBlock'

describe('rgbToHexColorBlock: the only colour form sent to the native top veil', () => {
  it('turns an opaque rgb() into #rrggbb', () => {
    expect(rgbToHexColorBlock('rgb(23, 23, 23)')).toBe('#171717')
    expect(rgbToHexColorBlock('rgb(255, 0, 9)')).toBe('#ff0009')
  })
  it('sends nothing for anything else', () => {
    expect(rgbToHexColorBlock('rgba(0, 0, 0, 0)')).toBeUndefined()
    expect(rgbToHexColorBlock('')).toBeUndefined()
    expect(rgbToHexColorBlock('red')).toBeUndefined()
  })
})
