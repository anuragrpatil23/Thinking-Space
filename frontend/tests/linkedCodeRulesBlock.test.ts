import { describe, expect, it } from 'vitest'
import * as desktop from '../electron/src/lego_blocks/linkedFoldersBlock'
import {
  assertLinkedCodeReadableBlock,
  isBlockedLinkedCodeNameBlock,
  linkedCodeCheckedTextBlock,
  linkedCodePathPartsBlock,
  LINKED_CODE_DATA_EXTENSIONS_BLOCK,
  LINKED_CODE_GENERATED_FOLDERS_BLOCK,
  LINKED_CODE_IMAGE_EXTENSIONS_BLOCK,
  LINKED_CODE_MAX_DATA_BYTES_BLOCK,
  LINKED_CODE_MAX_TEXT_BYTES_BLOCK,
  LINKED_CODE_SECRET_CONTENT_BLOCK,
  LINKED_CODE_TEXT_EXTENSIONS_BLOCK,
  LINKED_CODE_TEXT_NAMES_BLOCK,
} from '../src/services/lego_blocks/units/linkedCodeRulesBlock'

const sorted = (set: ReadonlySet<string>) => [...set].sort()

describe('linkedCodeRulesBlock', () => {
  // The renderer's copy decides what a GitHub repo may show. If the desktop's rules change, this copy must too.
  it('is the same as the rules the desktop applies', () => {
    expect(sorted(LINKED_CODE_GENERATED_FOLDERS_BLOCK)).toEqual(sorted(desktop.GENERATED_FOLDERS))
    expect(sorted(LINKED_CODE_TEXT_EXTENSIONS_BLOCK)).toEqual(sorted(desktop.CODE_TEXT_EXTENSIONS))
    expect(sorted(LINKED_CODE_TEXT_NAMES_BLOCK)).toEqual(sorted(desktop.CODE_TEXT_NAMES))
    expect(sorted(LINKED_CODE_DATA_EXTENSIONS_BLOCK)).toEqual(sorted(desktop.CODE_DATA_EXTENSIONS))
    expect(sorted(LINKED_CODE_IMAGE_EXTENSIONS_BLOCK)).toEqual(sorted(desktop.DOCUMENT_BYTE_EXTENSIONS))
    expect(LINKED_CODE_MAX_TEXT_BYTES_BLOCK).toBe(desktop.MAX_CODE_TEXT_BYTES)
    expect(LINKED_CODE_MAX_DATA_BYTES_BLOCK).toBe(desktop.MAX_CODE_DATA_BYTES)
    expect(LINKED_CODE_SECRET_CONTENT_BLOCK.source).toBe(desktop.SECRET_CONTENT.source)
    expect(LINKED_CODE_SECRET_CONTENT_BLOCK.flags).toBe(desktop.SECRET_CONTENT.flags)
    for (const name of ['.env', '.git', 'secrets.json', 'credentials', 'api_keys.yaml', 'token.txt', 'my-token.json', 'service-account-x.json', 'id_rsa', 'cert.pem', 'run.env', 'README.md', 'tokens.py', 'notes.md', 'records.jsonl', 'author.txt', 'authors.md']) {
      expect(isBlockedLinkedCodeNameBlock(name), name).toBe(desktop.isBlockedLinkedNameBlock(name))
    }
  })

  it('refuses paths that climb, are absolute, or pass through a hidden or secret name', () => {
    expect(linkedCodePathPartsBlock('experiments/./01//README.md')).toEqual(['experiments', '01', 'README.md'])
    expect(linkedCodePathPartsBlock('')).toEqual([])
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'a\\b', 'a\0b', '.git/config', 'runs/.env', 'x/secrets.json']) {
      expect(() => linkedCodePathPartsBlock(bad), bad).toThrow()
    }
    expect(() => linkedCodePathPartsBlock(42)).toThrow()
  })

  it('checks the kind and the size before anything is fetched', () => {
    expect(() => assertLinkedCodeReadableBlock('README.md', 100, 'text')).not.toThrow()
    expect(() => assertLinkedCodeReadableBlock('experiment_id', 12, 'text')).not.toThrow()
    expect(() => assertLinkedCodeReadableBlock('model.bin', 100, 'text')).toThrow('not shown as text')
    expect(() => assertLinkedCodeReadableBlock('records.jsonl', LINKED_CODE_MAX_TEXT_BYTES_BLOCK + 1, 'text')).toThrow('too large')
    expect(() => assertLinkedCodeReadableBlock('records.jsonl', LINKED_CODE_MAX_TEXT_BYTES_BLOCK + 1, 'data')).not.toThrow()
    expect(() => assertLinkedCodeReadableBlock('records.jsonl', LINKED_CODE_MAX_DATA_BYTES_BLOCK + 1, 'data')).toThrow('too large')
    expect(() => assertLinkedCodeReadableBlock('run.py', 10, 'data')).toThrow('Only data files')
    expect(() => assertLinkedCodeReadableBlock('plot.PNG', 10, 'image')).not.toThrow()
    expect(() => assertLinkedCodeReadableBlock('run.py', 10, 'image')).toThrow()
  })

  it('will not show binary content or a file holding a key', () => {
    const bytes = (text: string) => new TextEncoder().encode(text)
    expect(linkedCodeCheckedTextBlock(bytes('plain words'))).toBe('plain words')
    expect(() => linkedCodeCheckedTextBlock(new Uint8Array([104, 0, 105]))).toThrow('not text')
    expect(() => linkedCodeCheckedTextBlock(bytes(`token = "ghp_${'a'.repeat(36)}"`))).toThrow('holds a key')
  })
})
