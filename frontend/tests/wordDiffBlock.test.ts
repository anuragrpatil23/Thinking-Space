import { describe, expect, it } from 'vitest'
import { buildWordDiffOpsBlock } from '@/services/lego_blocks/units/lineDiffBlock'

// The AI review in the editor and the revision table both draw these ops. The
// expected values were recorded from the two copies this function replaced.
const short = (before: string, after: string) =>
  buildWordDiffOpsBlock(before, after).map((op) => `${{ equal: '=', added: '+', removed: '-' }[op.kind]}${op.text}`)

describe('buildWordDiffOpsBlock', () => {
  it('keeps whitespace runs as their own tokens, removal before addition', () => {
    expect(short('one two  three', 'one 2  three four')).toEqual([
      '=one', '= ', '-two', '+2', '=  ', '=three', '+ ', '+four',
    ])
  })

  it('handles an empty side', () => {
    expect(short('', '')).toEqual([])
    expect(short('', 'new text')).toEqual(['+new', '+ ', '+text'])
    expect(short('old', '')).toEqual(['-old'])
  })

  it('answers whole-line removed and added past the cell limit', () => {
    const before = Array.from({ length: 100 }, (_, i) => `a${i}`).join(' ')
    const after = Array.from({ length: 100 }, (_, i) => `b${i}`).join(' ')
    expect(buildWordDiffOpsBlock(before, after)).toEqual([
      { kind: 'removed', text: before },
      { kind: 'added', text: after },
    ])
  })
})
