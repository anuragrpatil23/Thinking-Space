import { describe, expect, it } from 'vitest'
import { csvCellBlock, splitCsvLineBlock } from '@/personal_extension/services/lego_blocks/units/csvLineBlock'
import { parseFrontmatterBlock, readFrontmatterAndBodyBlock, splitRecordFrontmatterBlock } from '@/personal_extension/services/lego_blocks/units/recordFrontmatterBlock'

// F9's shared file readers, each on the shapes its files really have. They
// replaced copies that gave exactly these answers.

describe('one CSV line', () => {
  it('splits plain, quoted, doubled-quote and empty cells', () => {
    expect(splitCsvLineBlock('2026-11-01,yahoo-daily,2027,1.5e9,31 analysts,,')).toEqual(['2026-11-01', 'yahoo-daily', '2027', '1.5e9', '31 analysts', '', ''])
    expect(splitCsvLineBlock('a,"Cloud, edge",b')).toEqual(['a', 'Cloud, edge', 'b'])
    expect(splitCsvLineBlock('"the ""big"" one", x ')).toEqual(['the "big" one', ' x '])
    expect(splitCsvLineBlock('')).toEqual([''])
  })

  it('quotes a cell only when it must, and reads back what it wrote', () => {
    expect(['plain', '', 'a b', "it's"].map(csvCellBlock)).toEqual(['plain', '', 'a b', "it's"])
    expect(csvCellBlock('a,b')).toBe('"a,b"')
    expect(csvCellBlock('say "x"')).toBe('"say ""x"""')
    expect(csvCellBlock('two\nlines')).toBe('"two\nlines"')
    const cells = ['2026-11-01', 'Cloud, edge', 'say "x"', '', ' padded ']
    expect(splitCsvLineBlock(cells.map(csvCellBlock).join(','))).toEqual(cells)
  })
})

describe('readFrontmatterAndBodyBlock', () => {
  it('reads the block and drops the blank line before the body', () => {
    expect(readFrontmatterAndBodyBlock('---\ntype: study\nticker: AAA\n---\n\n## Notes\n')).toEqual({ frontmatter: { type: 'study', ticker: 'AAA' }, body: '## Notes\n' })
  })

  it('allows blank lines before the block, Windows line ends and spaces after the closing line', () => {
    expect(readFrontmatterAndBodyBlock('\n\n---\r\na: 1\r\n---  \r\nBody')).toMatchObject({ frontmatter: { a: 1 } })
    expect(parseFrontmatterBlock('---\na: 1\n---  \nBody')).toEqual({ a: 1 })
  })

  it('does not end at a longer dashed line', () => {
    expect(parseFrontmatterBlock('---\na: |\n  x\n  ---- y\nb: 2\n---\n')).toMatchObject({ b: 2 })
  })

  it('gives null, not an error, for no block, an open one, broken YAML or a list', () => {
    for (const text of ['Just text', '---', '---\na: 1\n', '---\na: [1\n---\nBody', '---\n- a\n---\nBody', '---\n---\nBody']) expect(parseFrontmatterBlock(text)).toBeNull()
    expect(readFrontmatterAndBodyBlock('---\na: [1\n---\nBody').body).toBe('Body')
    expect(readFrontmatterAndBodyBlock('---\na: 1\n').body).toBe('---\na: 1\n')
  })
})

describe('splitRecordFrontmatterBlock', () => {
  it('reads the block and the body without the blank lines before it', () => {
    expect(splitRecordFrontmatterBlock('---\ntype: brief\n---\n\n\nBody\n')).toEqual({ fm: { type: 'brief' }, body: 'Body\n' })
  })

  it('gives null when the block is not first, not closed, broken or a list', () => {
    for (const text of ['\n---\na: 1\n---\n', '---\na: 1\n', '---\na: [1\n---\n', '---\n- a\n---\n']) expect(splitRecordFrontmatterBlock(text)).toBeNull()
  })
})
