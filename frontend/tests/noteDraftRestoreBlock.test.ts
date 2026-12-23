import { describe, expect, it } from 'vitest'

import { joinDraftOntoNoteBlock } from '@/services/lego_blocks/units/noteDraftRestoreBlock'

const FM = '---\ntitle: "x"\n---\n'
const canvas = (id: string) => `\`\`\`thinkspace-canvas v1\n{"id":"${id}"}\n\`\`\``

describe('joinDraftOntoNoteBlock', () => {
  it('takes the draft when it holds all of the note', () => {
    expect(joinDraftOntoNoteBlock('a\nb\nc', `${FM}\na\nc\n`)).toBe(`${FM}\na\nb\nc\n`)
    expect(joinDraftOntoNoteBlock('hello world', `${FM}hello wor\n`)).toBe(`${FM}hello world\n`)
  })

  it('keeps the line ends of a note from Windows', () => {
    expect(joinDraftOntoNoteBlock('a\nb\nc', 'a\r\nb\r\n')).toBe('a\r\nb\r\nc\r\n')
  })

  it('leaves the file byte for byte when it holds all of the draft', () => {
    const file = `${FM}\n\na\nb\n\n`
    expect(joinDraftOntoNoteBlock('b', file)).toBe(file)
  })

  it('puts the draft\'s own lines below when both went their own way', () => {
    expect(joinDraftOntoNoteBlock('a\nmine\nz', `${FM}a\ntheirs\nz\n`)).toBe(`${FM}a\ntheirs\nz\n\nmine\n`)
  })

  it('keeps the file\'s frontmatter, and the draft\'s when the file has none', () => {
    expect(joinDraftOntoNoteBlock('---\ntitle: "old"\n---\na\nb', `${FM}a`)).toBe(`${FM}a\nb\n`)
    expect(joinDraftOntoNoteBlock(`${FM}a\nb`, 'a')).toBe(`${FM}a\nb\n`)
  })

  it('keeps a drawing only one side has, after the text', () => {
    expect(joinDraftOntoNoteBlock(`mine\n\n${canvas('1')}`, `${FM}theirs\n`)).toBe(`${FM}theirs\n\nmine\n\n${canvas('1')}\n`)
    const joined = joinDraftOntoNoteBlock('mine', `${FM}theirs\n\n${canvas('1')}\n`)!
    expect(joined).toContain('mine')
    expect(joined.indexOf('mine')).toBeLessThan(joined.indexOf('thinkspace-canvas'))
  })

  it('does not choose between two drawings', () => {
    expect(joinDraftOntoNoteBlock(`a\n${canvas('1')}`, `a\n${canvas('2')}`)).toBeNull()
  })

  // Every line of both texts is in the result, whatever the two look like.
  it('never drops a line', () => {
    const pick = (seed: number) => Array.from({ length: 1 + (seed % 6) }, (_, i) => 'abcd'[(seed * 7 + i * i * 3 + (seed >> i)) % 4].repeat(1 + ((seed + i) % 3)))
    for (let a = 0; a < 60; a += 1) {
      for (let b = 0; b < 60; b += 1) {
        const [mine, theirs] = [pick(a), pick(b * 5 + 1)]
        const lines = joinDraftOntoNoteBlock(mine.join('\n'), FM + theirs.join('\n'))!.split('\n')
        for (const line of [...mine, ...theirs]) {
          expect(lines.some(found => found.includes(line)), `${mine} | ${theirs} | ${lines}`).toBe(true)
        }
      }
    }
  })
})
