import pako from 'pako'
import { utf8ToBytesBlock, bytesToUtf8Block } from '@/services/lego_blocks/units/byteEncodingBlock'

// The parts of an Excel file (a zip). A part nobody changes is written back as the same packed bytes,
// so what this app does not know about (charts, pictures, a pivot table) goes through untouched.

interface ZipPartBlock {
  name: string
  method: number
  time: number
  date: number
  crc: number
  size: number
  packed: Uint8Array
}

export class XlsxZipBlock {
  private constructor(private readonly parts: ZipPartBlock[]) {}

  static read(bytes: Uint8Array): XlsxZipBlock {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const end = endRecordAt(view)
    if (end < 0) throw new Error('This is not an Excel workbook: it is damaged, or locked with a password.')
    const count = view.getUint16(end + 10, true)
    let at = view.getUint32(end + 16, true)
    if (count === 0xffff || at === 0xffffffff) throw new Error('This workbook is too big to open here.')
    const parts: ZipPartBlock[] = []
    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new Error('This workbook is damaged: its list of parts cannot be read.')
      const nameLength = view.getUint16(at + 28, true)
      const local = view.getUint32(at + 42, true)
      const name = bytesToUtf8Block(bytes.subarray(at + 46, at + 46 + nameLength))
      if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`This workbook is damaged: ${name} cannot be read.`)
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      parts.push({
        name,
        method: view.getUint16(at + 10, true),
        time: view.getUint16(at + 12, true),
        date: view.getUint16(at + 14, true),
        crc: view.getUint32(at + 16, true),
        size: view.getUint32(at + 24, true),
        packed: bytes.subarray(start, start + view.getUint32(at + 20, true)),
      })
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    }
    return new XlsxZipBlock(parts)
  }

  names(): string[] {
    return this.parts.map(part => part.name)
  }

  text(name: string): string | null {
    const part = this.parts.find(one => one.name === name)
    if (!part) return null
    if (part.method === 0) return bytesToUtf8Block(part.packed)
    if (part.method === 8) return bytesToUtf8Block(pako.inflateRaw(part.packed))
    throw new Error(`This workbook is packed in a way that cannot be read here (${name}).`)
  }

  setText(name: string, text: string): void {
    const data = utf8ToBytesBlock(text)
    const now = new Date()
    const next: ZipPartBlock = {
      name,
      method: 8,
      time: (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1),
      date: ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(),
      crc: crc32(data),
      size: data.length,
      packed: pako.deflateRaw(data),
    }
    const index = this.parts.findIndex(part => part.name === name)
    if (index < 0) this.parts.push(next)
    else this.parts[index] = next
  }

  remove(name: string): void {
    const index = this.parts.findIndex(part => part.name === name)
    if (index >= 0) this.parts.splice(index, 1)
  }

  write(): Uint8Array {
    const chunks: Uint8Array[] = []
    const central: Uint8Array[] = []
    let offset = 0
    for (const part of this.parts) {
      const name = utf8ToBytesBlock(part.name)
      const local = new Uint8Array(30 + name.length)
      const head = new DataView(local.buffer)
      head.setUint32(0, 0x04034b50, true)
      writeCommon(head, 4, part, name.length)
      local.set(name, 30)
      chunks.push(local, part.packed)

      const record = new Uint8Array(46 + name.length)
      const entry = new DataView(record.buffer)
      entry.setUint32(0, 0x02014b50, true)
      entry.setUint16(4, 20, true)
      writeCommon(entry, 6, part, name.length)
      entry.setUint32(42, offset, true)
      record.set(name, 46)
      central.push(record)
      offset += local.length + part.packed.length
    }
    const centralSize = central.reduce((sum, record) => sum + record.length, 0)
    const end = new Uint8Array(22)
    const tail = new DataView(end.buffer)
    tail.setUint32(0, 0x06054b50, true)
    tail.setUint16(8, this.parts.length, true)
    tail.setUint16(10, this.parts.length, true)
    tail.setUint32(12, centralSize, true)
    tail.setUint32(16, offset, true)

    const out = new Uint8Array(offset + centralSize + 22)
    let at = 0
    for (const chunk of [...chunks, ...central, end]) { out.set(chunk, at); at += chunk.length }
    return out
  }
}

/** What a part's own header and its line in the list of parts have in common. Names are UTF-8 (0x800). */
function writeCommon(view: DataView, at: number, part: ZipPartBlock, nameLength: number): void {
  view.setUint16(at, 20, true)
  view.setUint16(at + 2, 0x800, true)
  view.setUint16(at + 4, part.method, true)
  view.setUint16(at + 6, part.time, true)
  view.setUint16(at + 8, part.date, true)
  view.setUint32(at + 10, part.crc, true)
  view.setUint32(at + 14, part.packed.length, true)
  view.setUint32(at + 18, part.size, true)
  view.setUint16(at + 22, nameLength, true)
}

function endRecordAt(view: DataView): number {
  for (let i = view.byteLength - 22; i >= Math.max(0, view.byteLength - 0xffff - 22); i--) {
    if (view.getUint32(i, true) === 0x06054b50) return i
  }
  return -1
}

let crcTable: Uint32Array | null = null
function crc32(data: Uint8Array): number {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, i) => {
    let c = i
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    return c >>> 0
  })
  let crc = -1
  for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 0xff]
  return (crc ^ -1) >>> 0
}
