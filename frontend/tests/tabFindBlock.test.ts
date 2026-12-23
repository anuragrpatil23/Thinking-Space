import { describe, expect, it } from 'vitest'
import { indexTabFindBlock, isTabFindRecordBlock, rankTabFindBlock } from '@/services/lego_blocks/units/tabFindBlock'
import { rankVaultSearchBlock, type VaultSearchDoc } from '@/services/lego_blocks/units/vaultSearchRankBlock'

const plants = indexTabFindBlock('plants', {
  items: [
    { title: 'Fern', description: 'Kitchen', text: 'Bought at the market', place: { id: 'fern' } },
    { title: 'Water lily', text: 'Likes the pond. Do not move the fern beside it.', at: '2020-01-01', place: { id: 'lily' } },
  ],
  recordFolders: ['personal-tabs/plants/plants/'],
})
const note = (name: string, content = ''): VaultSearchDoc => ({ path: `${name}.md`, kind: 'file', name, title: '', tags: '', folder: '', content, mtime: 0 })
const noteScore = (doc: VaultSearchDoc, query: string) => rankVaultSearchBlock([doc], query).hits[0].score
const placesOf = (query: string) => rankTabFindBlock([plants], query, 10).map(({ item }) => item.place)

describe('what tabs offer to the search', () => {
  it('finds a thing by its title first, then by its text and where it belongs', () => {
    expect(placesOf('fern')).toEqual([{ id: 'fern' }, { id: 'lily' }])
    expect(placesOf('kitchen market')).toEqual([{ id: 'fern' }])
    expect(placesOf('cactus')).toEqual([])
    expect(placesOf('férn, the')).toEqual([{ id: 'fern' }, { id: 'lily' }])
  })

  it('puts the note first when both match as well, and the thing first when it matches better', () => {
    const [byTitle] = rankTabFindBlock([plants], 'fern', 1)
    expect(noteScore(note('fern'), 'fern')).toBeGreaterThan(byTitle.score)
    expect(byTitle.score).toBeGreaterThan(noteScore(note('garden', 'the fern is fine'), 'fern'))
  })

  it('knows the files that are the records of what it offers', () => {
    expect(isTabFindRecordBlock([plants], 'personal-tabs/plants/plants/fern.md')).toBe(true)
    expect(isTabFindRecordBlock([plants], 'personal-tabs/plants/plants-old/fern.md')).toBe(false)
  })
})
