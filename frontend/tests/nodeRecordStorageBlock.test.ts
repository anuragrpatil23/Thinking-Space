import { describe, expect, it } from 'vitest'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { nodeRecordForStorageBlock } from '@/services/lego_blocks/units/nodeRecordStorageBlock'

const note = (more: Partial<NodeRecord> = {}): Omit<NodeRecord, 'id'> => ({
  uuid: 'u1', key: 'k1', title: 'Soil Tests', type: 'task', level: 5, filePath: 'a.md', tags: ['Beds', ''], status: 'active', createdAt: '', updatedAt: '', ...more,
})

describe('a note\'s record made ready for the index', () => {
  it('gives an empty uuid or key none, so that two such notes do not meet on a unique index', () => {
    const row = nodeRecordForStorageBlock(note({ uuid: ' ', key: '' }))
    expect([row.uuid, row.key]).toEqual([undefined, undefined])
  })

  it('marks a note without a parent, so that the roots can be looked up', () => {
    expect(nodeRecordForStorageBlock(note()).parent).toBe('')
    expect(nodeRecordForStorageBlock(note({ parent: 'garden' })).parent).toBe('garden')
  })

  it('puts what search looks through in one lowercase text, metadata included', () => {
    const row = nodeRecordForStorageBlock(note({ owner: 'Me', bodyExcerpt: 'Wet Clay', metadata: { Site: { Names: ['North', 'East'] } } }))
    expect(row.tags).toEqual(['Beds'])
    expect(row.metadataKeys).toEqual(['Site', 'Site.Names'])
    expect(row.searchText).toBe('soil tests k1 beds wet clay me site names north east')
  })

  it('leaves the record it was given alone', () => {
    const given = note({ metadata: { a: ['b'] } })
    const row = nodeRecordForStorageBlock(given)
    ;(row.metadata!.a as string[]).push('c')
    expect(given.metadata).toEqual({ a: ['b'] })
  })
})
