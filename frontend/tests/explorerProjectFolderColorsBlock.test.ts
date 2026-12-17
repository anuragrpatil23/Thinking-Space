import { describe, expect, it } from 'vitest'
import { projectFolderColorRulesBlock } from '@/components/lego_blocks/units/explorerProjectFolderColorsBlock'
import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'

const project = (key: string, roots: string[], color = '') => ({ key, roots, color }) as unknown as ProjectBlock

describe('projectFolderColorRulesBlock', () => {
  it('softens picked and automatic colours alike, never using them raw', () => {
    const rules = projectFolderColorRulesBlock([project('a', ['x/a'], '#2bdce9'), project('b', ['x/b'])], false)
    expect(rules[0].color).toBe('oklch(from #2bdce9 clamp(0.74, l, 0.83) min(c, 0.12) h)')
    expect(rules[1].color).toMatch(/^oklch\(from rgb\(.+\) clamp\(.+\) min\(c, .+\) h\)$/)
  })

  it('writes shallow folders first and skips roots outside the vault', () => {
    const rules = projectFolderColorRulesBlock([project('in', ['x/a/b']), project('out', ['x/a', '/abs'])], true)
    expect(rules.map((r) => r.folderPath)).toEqual(['x/a', 'x/a/b'])
  })
})
