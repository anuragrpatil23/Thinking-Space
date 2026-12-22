import * as appArrow from 'apache-arrow'

// An Arrow table of text columns, built from its parts. Arrow's own builders
// (vectorFromArray, tableFromArrays) make their null check with new Function,
// which the desktop window's CSP refuses (no 'unsafe-eval'), so the SQL box
// stages a tab's rows this way: one UTF-8 byte array, an offset per row and a
// null bitmap per column. A null value is NULL in DuckDB; '' stays ''.

/** The parts of Arrow used here. DuckDB's Node build knows only tables from its own copy, so tests hand that one in. */
export type ArrowPartsBlock = Pick<typeof appArrow, 'Table' | 'Utf8' | 'makeData' | 'makeVector'>

export interface ArrowTextColumnBlock { name: string; values: Array<string | null> }

const encoder = new TextEncoder()

export function arrowTextVectorBlock(values: Array<string | null>, { Utf8, makeData, makeVector }: ArrowPartsBlock = appArrow) {
  const length = values.length
  const valueOffsets = new Int32Array(length + 1)
  const nullBitmap = new Uint8Array(Math.ceil(length / 8))
  const parts: Uint8Array[] = []
  let size = 0
  let nullCount = 0
  for (let index = 0; index < length; index += 1) {
    const value = values[index]
    if (value === null || value === undefined) {
      nullCount += 1
    } else {
      nullBitmap[index >> 3] |= 1 << (index & 7)
      const bytes = encoder.encode(value)
      parts.push(bytes)
      size += bytes.length
    }
    valueOffsets[index + 1] = size
  }
  const data = new Uint8Array(size)
  let at = 0
  for (const bytes of parts) { data.set(bytes, at); at += bytes.length }
  return makeVector(makeData({ type: new Utf8(), length, nullCount, nullBitmap, valueOffsets, data }))
}

export function arrowTextTableBlock(columns: ArrowTextColumnBlock[], rowCount: number, arrow: ArrowPartsBlock = appArrow): appArrow.Table {
  const { Table } = arrow
  if (!columns.length) return new Table({ empty: arrowTextVectorBlock(new Array<string | null>(rowCount).fill(null), arrow) })
  return new Table(Object.fromEntries(columns.map(column => [column.name, arrowTextVectorBlock(column.values, arrow)])))
}
