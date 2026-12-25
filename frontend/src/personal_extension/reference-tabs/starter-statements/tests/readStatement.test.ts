import { describe, expect, it } from 'vitest'
import { amountOf, dayOf, linesInPdf, linesInSheet, named } from '../readStatementBlock'

const sheet = (...rows: Array<Array<string | number | null>>) => ({ sheets: [{ name: 'Statement', rows }] })

describe('reading a statement', () => {
  it('knows money that left however it is printed, and a day only when it can be one day', () => {
    expect(['1,23,456.00', '-12.00', '(12.00)', '12.00)', 'twelve'].map(amountOf)).toEqual([123456, -12, -12, null, null])
    // Cents after a comma: a guess would make it a hundred times as much.
    expect(['12,50', '1.234,50', '1,234', '-1 234.5'].map(amountOf)).toEqual([null, null, 1234, -1234.5])
    expect(['2026-11-03', '3 Nov 2026', '03/11/2026'].map(dayOf)).toEqual(['2026-11-03', '2026-11-03', null])
  })

  it('leaves out what is around the lines, and stops at a line it cannot read', () => {
    expect(linesInSheet(sheet(['Account', 'Everyday'], ['Date', 'Details', 'Amount'], ['2026-11-03', 'Coffee', '-3.40'], [null, 'Total', -3.4])))
      .toEqual([{ day: '2026-11-03', account: 'Everyday', what: 'Coffee', amount: -3.4 }])
    expect(() => linesInSheet(sheet(['Date', 'Details', 'Amount'], ['2026-11-03', 'Coffee', 'three']))).toThrow('Row 2 of "Statement" has an amount that could not be read')
    expect(() => linesInSheet(sheet(['Name', 'Colour']))).toThrow('No row with the headings')
  })

  it('without any words is a scan, not an empty statement', () => {
    expect(() => linesInPdf({ pages: [{ width: 595, height: 842, items: [] }] })).toThrow('It may be a scan')
  })

  it('names two equal lines apart, the same way every time', () => {
    const coffee = { day: '2026-11-03', account: 'Everyday', what: 'Coffee', amount: -3.4 }
    const names = named([coffee, coffee]).map(entry => entry.line)
    expect(new Set(names).size).toBe(2)
    expect(named([coffee, coffee]).map(entry => entry.line)).toEqual(names)
  })
})
