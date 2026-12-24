import { describe, expect, it } from 'vitest'
import { fileKindIconBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import { searchLineBlock } from '@/services/lego_blocks/units/searchLineBlock'
import { rankVaultSearchBlock, type VaultSearchDoc } from '@/services/lego_blocks/units/vaultSearchRankBlock'

describe('the line of a note that a search shows', () => {
  it('is the one with the most of the words, as it reads', () => {
    const body = '# Week\n\nThe garden is dry.\n- [ ] Water the **garden beds** before [[Noon|noon]]\n'
    expect(searchLineBlock(body, 'garden')).toEqual({ text: 'The garden is dry.', words: ['garden'] })
    expect(searchLineBlock(body, 'water garden')).toEqual({ text: 'Water the garden beds before noon', words: ['water', 'garden'] })
  })

  it('begins shortly before the word, and marks a word only from its start', () => {
    const line = searchLineBlock('Nobody gave permission for the long and difficult work on the mission itself', 'mission')!
    expect(line.words).toEqual(['mission'])
    expect(line.text).toMatch(/^….{0,24}mission itself$/)
  })

  it('reads a row of a table and a text of a drawing as words', () => {
    expect(searchLineBlock('| Bed | beans |', 'beans')?.text).toBe('Bed beans')
    expect(searchLineBlock('Rows of beans ^word0', 'beans')?.text).toBe('Rows of beans')
  })

  it('is none when the words are nowhere to be read', () => {
    expect(searchLineBlock('see [this](https://a.test/garden)', 'garden')).toBeNull()
    expect(searchLineBlock('text', '')).toBeNull()
  })
})

describe('pictures among notes', () => {
  const now = Date.now() / 1000
  const file = (path: string, name: string, mtime: number): VaultSearchDoc => ({ path, kind: 'file', name, title: '', tags: '', folder: '', content: '', mtime })

  it('come after a note that matches as well, however new and short, and before one that matches worse', () => {
    const { hits } = rankVaultSearchBlock([
      file('garden 1.png', 'garden 1', now - 60),
      file('garden plan for the whole of the coming year.md', 'garden plan for the whole of the coming year', 0),
      file('ungardened.md', 'ungardened', 0),
    ], 'garden')
    expect(hits.map(hit => hit.path)).toEqual(['garden plan for the whole of the coming year.md', 'garden 1.png', 'ungardened.md'])
  })

  it('and every kind of file has its own icon', () => {
    const icons = ['a.md', 'a.png', 'a.excalidraw.md', 'a.pdf', 'a.epub', 'a.csv'].map(fileKindIconBlock)
    expect(new Set(icons).size).toBe(6)
  })
})
