import {
  decodeDelimitedTableBlock,
  encodeDelimitedTableBlock,
} from '@/services/lego_blocks/units/csvTableCodecBlock'
import {
  decodeGoogleSheetFileBlock,
  encodeGoogleSheetFileBlock,
} from '@/services/lego_blocks/units/googleSheetTableCodecBlock'
import {
  decodeXlsxTableBlock,
  saveXlsxTableBlock,
} from '@/services/lego_blocks/units/xlsxTableCodecBlock'
import {
  tableDocumentKindFromPathBlock,
} from '@/services/lego_blocks/units/tableDocumentPathBlock'
import {
  normalizeTableDocumentBlock,
  type TableDocKind,
  type TableDocumentBlock,
} from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import {
  utf8ToBytesBlock,
} from '@/services/lego_blocks/units/byteEncodingBlock'

export interface EncodedTableDocumentBlock {
  kind: TableDocKind
  text: string | null
  bytes: Uint8Array | null
}

export function decodeTableDocumentBlock(path: string, input: { text?: string | null; bytes?: Uint8Array | null }): TableDocumentBlock {
  const kind = tableDocumentKindFromPathBlock(path)
  if (kind === 'xlsx') {
    const bytes = input.bytes ?? utf8ToBytesBlock(input.text ?? '')
    return normalizeTableDocumentBlock(decodeXlsxTableBlock(bytes), 'xlsx')
  }
  if (kind === 'tsv') {
    return normalizeTableDocumentBlock(decodeDelimitedTableBlock(input.text ?? '', '\t'), 'tsv')
  }
  if (kind === 'csv') {
    return normalizeTableDocumentBlock(decodeDelimitedTableBlock(input.text ?? '', ','), 'csv')
  }
  return normalizeTableDocumentBlock(decodeGoogleSheetFileBlock(input.text ?? ''), 'gsheet')
}

const textOfBlock = (bytes: Uint8Array) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)

/** `original` is the file as it is now. An Excel file is that file with the changed cells written anew. */
export function encodeTableDocumentBlock(path: string, document: TableDocumentBlock, original: Uint8Array): EncodedTableDocumentBlock {
  const kind = tableDocumentKindFromPathBlock(path)
  const normalized = normalizeTableDocumentBlock(document, kind)

  if (kind === 'xlsx') {
    return {
      kind,
      text: null,
      bytes: saveXlsxTableBlock(original, normalized),
    }
  }
  if (kind === 'tsv') {
    const text = encodeDelimitedTableBlock(normalized, '\t', textOfBlock(original))
    return {
      kind,
      text,
      bytes: utf8ToBytesBlock(text),
    }
  }
  if (kind === 'csv') {
    const text = encodeDelimitedTableBlock(normalized, ',', textOfBlock(original))
    return {
      kind,
      text,
      bytes: utf8ToBytesBlock(text),
    }
  }
  const text = encodeGoogleSheetFileBlock(normalized, new TextDecoder().decode(original))
  return {
    kind,
    text,
    bytes: utf8ToBytesBlock(text),
  }
}
