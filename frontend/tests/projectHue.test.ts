import { describe, expect, it } from 'vitest'
import {
  assignProjectHuesBlock,
  hueOfPickedColorBlock,
  nameHueBlock,
  pastelColorBlock,
} from '@/services/lego_blocks/units/projectHueBlock'

const dist = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

describe('projectHueBlock', () => {
  it('gives a project its name hue when nothing is near it', () => {
    const hues = assignProjectHuesBlock(['sfbooks'], {})
    expect(hues.get('sfbooks')?.hue).toBeCloseTo(nameHueBlock('sfbooks'), 5)
  })

  it('keeps a picked colour on its own hue and moves an automatic one away from it', () => {
    const picked = '#87e8a2'
    const pickedHue = hueOfPickedColorBlock(picked)!.hue
    // A name whose own hue sits right on the pick.
    const clash = Array.from({ length: 5000 }, (_, i) => `p${i}`).find(n => dist(nameHueBlock(n), pickedHue) < 5)!
    const hues = assignProjectHuesBlock(['a-picked', clash], { 'a-picked': picked })
    expect(hues.get('a-picked')?.hue).toBeCloseTo(pickedHue, 5)
    expect(dist(hues.get(clash)!.hue, pickedHue)).toBeGreaterThanOrEqual(30)
  })

  it('is the same whatever order the list comes in', () => {
    const keys = ['sfj', 'sftravel', 'sfbooks', 'sfresearch', 'sfcommunication']
    const a = assignProjectHuesBlock(keys, { sfdl: '#87e8a2' })
    const b = assignProjectHuesBlock([...keys].reverse(), { sfdl: '#87e8a2' })
    for (const k of keys) expect(a.get(k)).toEqual(b.get(k))
  })

  it('makes a neon pick and an automatic colour equally soft', () => {
    const neon = pastelColorBlock(hueOfPickedColorBlock('#fbbf24')!, false)
    const auto = pastelColorBlock({ hue: nameHueBlock('sfbooks'), strength: 1 }, false)
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    expect(neon).not.toBe('#fbbf24')
    expect(Math.abs(lum(neon) - lum(auto))).toBeLessThan(40)
  })
})
