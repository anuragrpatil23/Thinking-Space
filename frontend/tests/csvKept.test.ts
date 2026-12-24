// A CSV file is read as others write it, and saving one cell changes nothing else in it.
import { expect, it } from 'vitest'
import { decodeTableDocumentBlock, encodeTableDocumentBlock } from '@/services/lego_blocks/integrations/tableDocumentCodecBlock'
import { splitCsvLineBlock } from '@/services/lego_blocks/units/csvLineBlock'

const bytesOf = (text: string) => new TextEncoder().encode(text)
const open = (text: string, path = 'a.csv') => decodeTableDocumentBlock(path, { text: new TextDecoder().decode(bytesOf(text)), bytes: bytesOf(text) })
const cells = (text: string) => open(text).sheets[0].rows.map(row => row.map(cell => cell.value))
/** The file after `was` in it became `now`. */
function saved(text: string, was = '', now = '', path = 'a.csv'): string {
  const table = open(text, path)
  for (const row of table.sheets[0].rows) for (const cell of row) if (was && cell.value === was) cell.value = now
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(encodeTableDocumentBlock(path, table, bytesOf(text)).bytes!)
}

it('a quote inside a cell is a letter: nothing after it is swallowed', () => {
  expect(cells('part,size\npipe,5" wide\nbolt,2\n').slice(0, 3)).toEqual([['part', 'size'], ['pipe', '5" wide'], ['bolt', '2']])
  expect(saved('a,x""y\r\n1,2\r\n')).toBe('a,"x""""y"\r\n1,2\r\n')
  expect(cells('a,"b ""c"", d"\n')[0]).toEqual(['a', 'b "c", d'])
})

it.each([
  ['the line ends of Windows', 'a,b\r\n1,2\r\n', 'a,b\r\n1,3\r\n'],
  ['the last line end', 'a,b\n1,2\n', 'a,b\n1,3\n'],
  ['no last line end', 'a,b\n1,2', 'a,b\n1,3'],
  ['the mark by which Excel knows the letters', '\uFEFFnaïve,b\r\n1,2\r\n', '\uFEFFnaïve,b\r\n1,3\r\n'],
])('keeps %s', (_what, before, after) => {
  expect(saved(before)).toBe(before)
  expect(saved(before, '2', '3')).toBe(after)
  expect(saved(before.replace(/,/g, '\t'), '2', '3', 'a.tsv')).toBe(after.replace(/,/g, '\t'))
})

it('a line end typed in a cell does not decide those of the file', () => {
  expect(saved('a,b\r\n1,2\r\n', '2', 'x\ny')).toBe('a,b\r\n1,"x\ny"\r\n')
  expect(saved('"x\ny",b\r\n1,2\r\n')).toBe('"x\ny",b\r\n1,2\r\n')
})

it('one line of a data file is read by the same rule', () => {
  expect(splitCsvLineBlock('pipe,5" wide,"a, ""b""", "c, d"')).toEqual(['pipe', '5" wide', 'a, "b"', ' c, d'])
})
