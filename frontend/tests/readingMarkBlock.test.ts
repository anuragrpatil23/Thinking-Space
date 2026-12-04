import { describe, expect, it } from 'vitest'
import {
  importedReadingMarkIdBlock,
  liveReadingMarksBlock,
  mergeReadingMarkFilesBlock,
  mintReadingMarkIdBlock,
  packReadingMarkStrokeBlock,
  parseReadingMarkFileBlock,
  parseReadingMarkFileNameBlock,
  readingSourceIdBlock,
  serializeReadingMarkFileBlock,
  unpackReadingMarkStrokeBlock,
  type ReadingMarkBlock,
  type ReadingMarkFileBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'

const source = { id: 'pdf-abc', kind: 'pdf' as const, path: 'Books/a.pdf' }

function mark(overrides: Partial<ReadingMarkBlock> = {}): ReadingMarkBlock {
  return { kind: 'text', at: 100, upd: 100, quote: 'q', loc: { page: 1 }, color: 'yellow', del: 0, ...overrides }
}

function file(marks: Record<string, ReadingMarkBlock>): ReadingMarkFileBlock {
  return { v: 1, source, marks }
}

describe('readingMarkBlock', () => {
  it('merges per mark: the newest copy wins, whichever device wrote it', () => {
    const merged = mergeReadingMarkFilesBlock([
      { install: 'aaaaaa', file: file({ m1: mark({ upd: 100, color: 'yellow' }), m2: mark({ upd: 100 }) }) },
      { install: 'bbbbbb', file: file({ m1: mark({ upd: 200, color: 'green' }) }) },
    ])
    expect(merged.get('m1')?.mark.color).toBe('green')
    expect(merged.size).toBe(2)
  })

  it('settles a tie the same way on every device', () => {
    const a = { install: 'aaaaaa', file: file({ m1: mark({ color: 'yellow' }) }) }
    const b = { install: 'bbbbbb', file: file({ m1: mark({ color: 'green' }) }) }
    expect(mergeReadingMarkFilesBlock([a, b]).get('m1')?.mark.color).toBe('green')
    expect(mergeReadingMarkFilesBlock([b, a]).get('m1')?.mark.color).toBe('green')
  })

  it('a tombstone on one device hides the mark another device still holds', () => {
    const merged = mergeReadingMarkFilesBlock([
      { install: 'aaaaaa', file: file({ m1: mark({ upd: 100 }) }) },
      { install: 'bbbbbb', file: file({ m1: mark({ upd: 300, del: 300 }) }) },
    ])
    expect(merged.has('m1')).toBe(true)
    expect(liveReadingMarksBlock(merged)).toEqual([])
  })

  it('lists live marks in reading order', () => {
    const merged = mergeReadingMarkFilesBlock([{
      install: 'aaaaaa',
      file: file({ late: mark({ pos: 0.9 }), early: mark({ pos: 0.1 }), middle: mark({ pos: 0.5 }) }),
    }])
    expect(liveReadingMarksBlock(merged).map((entry) => entry.id)).toEqual(['early', 'middle', 'late'])
  })

  it('round-trips a file and writes one mark per line', () => {
    const original = file({ b: mark({ note: 'n' }), a: mark({ kind: 'ink', strokes: [[1, 2, 3, 4]], dims: 2 }) })
    const text = serializeReadingMarkFileBlock(original)
    expect(parseReadingMarkFileBlock(text)).toEqual(original)
    expect(text.split('\n').filter((line) => line.startsWith('"'))).toHaveLength(2)
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'))
  })

  it('skips a broken mark without losing the rest of the file', () => {
    const parsed = parseReadingMarkFileBlock(JSON.stringify({
      v: 1, source, marks: { good: mark(), bad: { kind: 'text' }, worse: 7 },
    }))
    expect(Object.keys(parsed?.marks ?? {})).toEqual(['good'])
  })

  it('rejects what is not a mark file', () => {
    expect(parseReadingMarkFileBlock('not json')).toBeNull()
    expect(parseReadingMarkFileBlock('{"marks":{}}')).toBeNull()
  })

  it('gives an imported annotation the same id on every device', () => {
    const quads = [10.04, 700.01, 200, 700, 10, 688, 200, 688]
    const again = new Float32Array(quads)
    expect(importedReadingMarkIdBlock('pdf-abc', 3, quads)).toBe(importedReadingMarkIdBlock('pdf-abc', 3, again))
    expect(importedReadingMarkIdBlock('pdf-abc', 3, quads)).not.toBe(importedReadingMarkIdBlock('pdf-abc', 4, quads))
    expect(importedReadingMarkIdBlock('pdf-abc', 3, quads)).not.toBe(importedReadingMarkIdBlock('pdf-xyz', 3, quads))
  })

  it('mints ids that sort by time', () => {
    const earlier = mintReadingMarkIdBlock(1_000)
    const later = mintReadingMarkIdBlock(2_000_000)
    expect(earlier).toHaveLength(26)
    expect(earlier < later).toBe(true)
    expect(mintReadingMarkIdBlock(1_000)).not.toBe(earlier)
  })

  it('keeps a safe id readable and hashes one that is not a folder name', () => {
    expect(readingSourceIdBlock('pdf', '9f3a2c')).toBe('pdf-9f3a2c')
    expect(readingSourceIdBlock('markdown', 'notes/a b.md')).toMatch(/^markdown-[0-9a-f]{14}$/)
    expect(readingSourceIdBlock('epub', '../escape')).toMatch(/^epub-[0-9a-f]{14}$/)
  })

  it('reads install file names, including iCloud placeholders', () => {
    expect(parseReadingMarkFileNameBlock('a3f1c2.json')).toEqual({ install: 'a3f1c2', kind: 'text', fileName: 'a3f1c2.json' })
    expect(parseReadingMarkFileNameBlock('a3f1c2.ink.json')?.kind).toBe('ink')
    expect(parseReadingMarkFileNameBlock('.a3f1c2.ink.json.icloud')).toEqual({ install: 'a3f1c2', kind: 'ink', fileName: 'a3f1c2.ink.json' })
    expect(parseReadingMarkFileNameBlock('notes.json')).toBeNull()
  })

  it('packs strokes to integers and back', () => {
    const points = [{ x: 10.123, y: 20.5 }, { x: 11, y: 21.006 }]
    const packed = packReadingMarkStrokeBlock(points)
    expect(packed.every(Number.isInteger)).toBe(true)
    expect(unpackReadingMarkStrokeBlock(packed)).toEqual([{ x: 10.12, y: 20.5 }, { x: 11, y: 21.01 }])
  })
})
