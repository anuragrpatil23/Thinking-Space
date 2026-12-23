import { afterEach, describe, expect, it } from 'vitest'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { setCachedProjectColorsBlock, setCachedProjectKeysBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

// One project, one colour, on every page and every day (aiActivityColorsBlock.ts).

const NAMES = Array.from({ length: 50 }, (_, i) => `project-${i}`)
const colours = (names: string[]) => names.map(name => getProjectColor(name).stroke)

afterEach(() => { setCachedProjectKeysBlock([]); setCachedProjectColorsBlock({}) })

describe("a project's colour", () => {
  it('stays when another project is added', () => {
    for (let count = 1; count < NAMES.length; count += 1) {
      const there = NAMES.slice(0, count)
      setCachedProjectKeysBlock(there)
      const before = colours(there)
      setCachedProjectKeysBlock(NAMES.slice(0, count + 1))
      expect(colours(there)).toEqual(before)
    }
  })

  it('is its own among the projects a person defined', () => {
    setCachedProjectKeysBlock(NAMES)
    expect(new Set(colours(NAMES)).size).toBe(NAMES.length)
  })

  it('stays when another project gets a colour picked by hand, which wins', () => {
    setCachedProjectKeysBlock(NAMES)
    const before = colours(NAMES)
    setCachedProjectColorsBlock({ 'project-3': '#102030' })
    expect(getProjectColor('project-3').stroke).toBe('rgb(16,32,48)')
    expect(colours(NAMES).filter((colour, i) => colour !== before[i])).toEqual(['rgb(16,32,48)'])
  })

  it('of a folder that is no project does not depend on which projects there are', () => {
    const before = colours(['some-folder'])
    setCachedProjectKeysBlock(NAMES)
    expect(colours(['some-folder'])).toEqual(before)
  })
})
