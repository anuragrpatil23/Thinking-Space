import { describe, expect, it } from 'vitest'

import { decodeTabRecordBlock, encodeTabRecordBlock, type TabFieldBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'

const fields = {
  phone: { kind: 'text', fallback: '' } as TabFieldBlock<string>,
  watts: { kind: 'number', fallback: null } as TabFieldBlock<number | null>,
}
const NOTE = '---\ntitle: 1.10\nphone: 0123456789\nwatts: 7.50\nfirmware: 2.10\nyear: 2026\nid: lamp-1\n---\n'

describe('an item whose file was written by hand', () => {
  it('has its phone number whole, and its numbers as numbers', () => {
    const { record } = decodeTabRecordBlock(fields, NOTE, { path: 'x/lamp-1.md', id: 'lamp-1' })
    expect(record).toMatchObject({ title: '1.10', phone: '0123456789', watts: 7.5, extra: { firmware: '2.10', year: 2026 } })
  })

  it('keeps them when another field is saved', () => {
    const { record, frontmatter } = decodeTabRecordBlock(fields, NOTE, { path: 'x/lamp-1.md', id: 'lamp-1' })
    const text = encodeTabRecordBlock({ fields, marker: 'x/lamps', record: { ...record, watts: 9 }, previousFrontmatter: frontmatter, changed: ['watts'] })
    expect(text).toContain('title: "1.10"\nphone: "0123456789"\nwatts: 9\nfirmware: "2.10"\nyear: 2026\n')
  })
})
