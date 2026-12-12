import { describe, expect, it } from 'vitest'
import { normalizeVaultRelPathBlock, remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

describe('normalizeVaultRelPathBlock', () => {
  it('uses forward slashes and drops the ones at the ends', () => {
    expect(normalizeVaultRelPathBlock('//a\\b/c.md/')).toBe('a/b/c.md')
    expect(normalizeVaultRelPathBlock('\\a\\')).toBe('a')
    expect(normalizeVaultRelPathBlock('/')).toBe('')
    expect(normalizeVaultRelPathBlock('')).toBe('')
  })

  it('leaves spaces, a leading ./ and inner doubles to the caller', () => {
    expect(normalizeVaultRelPathBlock(' a ')).toBe(' a ')
    expect(normalizeVaultRelPathBlock('./a')).toBe('./a')
    expect(normalizeVaultRelPathBlock('a//b')).toBe('a//b')
  })
})

describe('remapPathAfterMoveBlock', () => {
  it('moves the path itself and everything under it', () => {
    expect(remapPathAfterMoveBlock('a/b', 'a/b', 'x')).toBe('x')
    expect(remapPathAfterMoveBlock('a/b/c.md', 'a/b', 'x/b')).toBe('x/b/c.md')
    expect(remapPathAfterMoveBlock('a/b/', 'a/b', 'x')).toBe('x')
  })

  it('leaves a sibling that only shares the start of its name', () => {
    expect(remapPathAfterMoveBlock('a/bc.md', 'a/b', 'x')).toBe('a/bc.md')
    expect(remapPathAfterMoveBlock('a', 'a/b', 'x')).toBe('a')
  })

  it('undoes itself with the two paths swapped', () => {
    const moved = remapPathAfterMoveBlock('a/b/c.md', 'a/b', 'x')
    expect(remapPathAfterMoveBlock(moved, 'x', 'a/b')).toBe('a/b/c.md')
  })
})
