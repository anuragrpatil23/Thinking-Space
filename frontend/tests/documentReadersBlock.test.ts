import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeDocumentProblemBlock, DocumentError, encodeDocumentProblemBlock } from '@/services/lego_blocks/units/documentProblemBlock'
import { decryptOfficeFileBlock, isEncryptedOfficeFileBlock, OfficePasswordBlock } from '@/services/lego_blocks/units/officeDecryptBlock'
import { readPdfTextPositionsBlock, type PdfJsLikeBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
import { readSheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { readZipMembersBlock } from '@/services/lego_blocks/units/zipMembersBlock'

// The document readers that run in the sandboxed reader window, against
// made-up files in tests/fixtures/documents (sample.xlsx written with
// openpyxl; .xls and .pdf converted from it by LibreOffice; the encrypted
// .xlsx by msoffcrypto-tool, the encrypted PDF by pypdf (AES-128), the zip by
// `zip -P`). sample.pdfplumber-chars.json is pdfplumber's chars on sample.pdf.

const FIXTURES = join(__dirname, 'fixtures/documents')
const file = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)))
const pdfjs = () => import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as Promise<PdfJsLikeBlock>
const problemOf = async (work: Promise<unknown> | (() => unknown)) => {
  try {
    await (typeof work === 'function' ? work() : work)
  } catch (error) {
    return (error as DocumentError).problem
  }
  return 'none'
}

const TRADES = [
  ['Date', 'Scrip', 'Qty', 'Rate', 'Note'],
  ['2026-04-01', 'ACME LTD', 10, 123.45, null],
  ['2026-04-02', 'WIDGET CO', -5, 99.5, 'sold'],
  [null, null, null, null, null],
  ['Total', null, 5, null, true],
  ['Merged', null, null, null, null],
]

describe('spreadsheets', () => {
  it('reads .xlsx and .xls cells as stored, as openpyxl and xlrd give them', () => {
    for (const name of ['sample.xlsx', 'sample.xls']) {
      const read = readSheetRowsBlock(file(name))
      expect(read.openedWith).toBe('none')
      expect(read.sheets).toEqual([{ name: 'Trades', rows: TRADES }, { name: 'Empty', rows: [] }])
    }
  })

  it('opens an encrypted .xlsx with the saved password that works, naming only its label', () => {
    const bytes = file('sample-encrypted.xlsx')
    expect(isEncryptedOfficeFileBlock(bytes)).toBe(true)
    expect(isEncryptedOfficeFileBlock(file('sample.xlsx'))).toBe(false)
    expect(() => decryptOfficeFileBlock(bytes, 'wrong')).toThrow(OfficePasswordBlock)
    const read = readSheetRowsBlock(bytes, [{ label: 'Old', value: 'nope' }, { label: 'Broker – Rajeev', value: 'test-pass-1' }])
    expect(read.openedWith).toEqual({ label: 'Broker – Rajeev' })
    expect(read.sheets[0].rows).toEqual(TRADES)
  })

  it('says a password is needed when none of the saved ones works', async () => {
    expect(await problemOf(() => readSheetRowsBlock(file('sample-encrypted.xlsx')))).toBe('needs-password')
    expect(await problemOf(() => readSheetRowsBlock(file('sample-encrypted.xlsx'), [{ label: 'x', value: 'y' }]))).toBe('needs-password')
  })

  it('reads CSV as written, every cell text', () => {
    const read = readSheetRowsBlock(new TextEncoder().encode('day,amount\n2026-04-01,0012.50\n'))
    expect(read.sheets[0].rows).toEqual([['day', 'amount'], ['2026-04-01', '0012.50']])
  })
})

describe('spreadsheets other programs made', () => {
  it('reads the days of a workbook that counts them from 1904', () => {
    expect(readSheetRowsBlock(file('days-from-1904.xlsx')).sheets[0].rows).toEqual([['2026-12-03', '2026-12-03T10:00:00', 12.5]])
  })
  it('keeps the accents of a CSV that is not UTF-8', () => {
    const words = 'Date,Details\n2026-12-03,Caf\u00e9 M\u00fcller\n'
    const rows = [['Date', 'Details'], ['2026-12-03', 'Caf\u00e9 M\u00fcller']]
    const windows = Uint8Array.from(words, letter => letter.charCodeAt(0))
    const wide = new Uint8Array(new Uint16Array([0xfeff, ...Array.from(words, letter => letter.charCodeAt(0))]).buffer)
    for (const bytes of [windows, wide, new TextEncoder().encode(words)]) expect(readSheetRowsBlock(bytes).sheets[0].rows).toEqual(rows)
  })
})

describe('PDFs', () => {
  it('gives every item with its position, agreeing with pdfplumber within a point', async () => {
    const read = await readPdfTextPositionsBlock(await pdfjs(), file('sample.pdf'))
    expect(read.openedWith).toBe('none')
    expect(read.pages[0]).toMatchObject({ width: 612, height: 792 })
    // pdfplumber's chars (text, x0, top), spaces left out. pdf.js items group
    // characters differently from pdfplumber's words, so compare characters:
    // the same ones in the same order, and each item starting where pdfplumber's
    // character does.
    const plumber = JSON.parse(readFileSync(join(FIXTURES, 'sample.pdfplumber-chars.json'), 'utf-8')) as Array<Array<[string, number, number]>>
    plumber.forEach((chars, index) => {
      const items = read.pages[index].items
      expect(items.map(item => item.text.replace(/\s/g, '')).join('')).toBe(chars.map(char => char[0]).join(''))
      let at = 0
      for (const item of items) {
        const text = item.text.replace(/\s/g, '')
        if (text && !/^\s/.test(item.text)) {
          expect(Math.abs(item.x - chars[at][1])).toBeLessThan(1)
          expect(Math.abs(item.y - chars[at][2])).toBeLessThan(1)
        }
        at += text.length
      }
    })
  })

  it('gives the same output twice', async () => {
    const lib = await pdfjs()
    expect(await readPdfTextPositionsBlock(lib, file('sample.pdf'))).toEqual(await readPdfTextPositionsBlock(lib, file('sample.pdf')))
  })

  it('opens a protected PDF with the saved password that works', async () => {
    const lib = await pdfjs()
    expect(await problemOf(readPdfTextPositionsBlock(lib, file('sample-encrypted.pdf')))).toBe('needs-password')
    expect(await problemOf(readPdfTextPositionsBlock(lib, file('sample-encrypted.pdf'), [{ label: 'a', value: 'b' }]))).toBe('needs-password')
    const read = await readPdfTextPositionsBlock(lib, file('sample-encrypted.pdf'), [{ label: 'a', value: 'b' }, { label: 'PAN', value: 'test-pass-2' }])
    expect(read.openedWith).toEqual({ label: 'PAN' })
    expect(read.pages).toEqual((await readPdfTextPositionsBlock(lib, file('sample.pdf'))).pages)
  })

  it('tells a non-PDF and a damaged PDF apart', async () => {
    const lib = await pdfjs()
    expect(await problemOf(readPdfTextPositionsBlock(lib, file('sample.xlsx')))).toBe('not-pdf')
    expect(await problemOf(readPdfTextPositionsBlock(lib, file('sample.pdf').slice(0, 400)))).toBe('unreadable')
  })
})

describe('zips', () => {
  it('unpacks a protected zip in memory with the saved password that works', async () => {
    expect(await problemOf(readZipMembersBlock(file('sample.zip')))).toBe('needs-password')
    const read = await readZipMembersBlock(file('sample.zip'), [{ label: 'a', value: 'b' }, { label: 'Nuvama', value: 'test-pass-3' }])
    expect(read.openedWith).toEqual({ label: 'Nuvama' })
    expect(read.members.map(member => member.name)).toEqual(['sample.pdf', 'sample.xlsx'])
    expect(read.members[0].bytes).toEqual(file('sample.pdf'))
    expect(await problemOf(readZipMembersBlock(file('sample.pdf')))).toBe('not-zip')
  })
})

describe('problems across processes', () => {
  it('survives being sent as text, even with Electron\'s words in front', () => {
    const sent = encodeDocumentProblemBlock(new DocumentError('needs-password', 'None of the saved passwords opens this PDF.'))
    const back = decodeDocumentProblemBlock(new Error(`Error invoking remote method 'tabDocuments:read': Error: ${sent}`))
    expect(back.problem).toBe('needs-password')
    expect(back.message).toBe('None of the saved passwords opens this PDF.')
    expect(decodeDocumentProblemBlock(new Error('boom')).problem).toBe('unreadable')
  })
})
