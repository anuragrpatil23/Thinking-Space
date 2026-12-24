// The same note changed here and elsewhere at once: no line either side wrote is missing afterwards.

import { describe, expect, it } from 'vitest'

import { joinEditsBlock } from '@/services/lego_blocks/units/joinEditsBlock'
import { rebaseBufferOntoWriteBlock } from '@/services/lego_blocks/units/noteComposerBlock'

const header = (time: string, tags = 'thought') => `---\nuuid: a\nupdated_at: "${time}"\ntags: [${tags}]\n---\n`
const fence = (what: string) => `\`\`\`thinkspace-canvas v1\n${what}\n\`\`\``

describe('joinEditsBlock', () => {
  it('takes each line from the one who changed it', () => {
    expect(joinEditsBlock('a\nb\nc\nd\n', 'PHONE\na\nb\nc\nd\nEND\n', 'a\nb\nmine\nc\nd\n')).toBe('PHONE\na\nb\nmine\nc\nd\nEND\n')
  })

  it('keeps both where both changed the same line', () => {
    expect(joinEditsBlock('one\nplan:\ntwo', 'one\nplan: theirs\ntwo', 'one\nplan: mine\ntwo')).toBe('one\nplan: theirs\nplan: mine\ntwo')
  })

  it('does not double what both wrote, or a line one only typed on', () => {
    expect(joinEditsBlock('a\n', 'a\nsame\n', 'a\nsame\n')).toBe('a\nsame\n')
    expect(joinEditsBlock('a', 'a word', 'a word and more')).toBe('a word and more')
  })

  it('keeps an edited line the other removed', () => {
    expect(joinEditsBlock('a\nb\nc', 'a\nc', 'a\nb edited\nc')).toBe('a\nb edited\nc')
    expect(joinEditsBlock('a\nb\nc', 'a\nb edited\nc', 'a\nc')).toBe('a\nb edited\nc')
  })

  it('keeps the properties that were changed elsewhere beside the ones changed here', () => {
    const note = (fields: string) => `---\nuuid: a\nday: 2026-08-01\n${fields}---\ntext\n`
    expect(joinEditsBlock(note('status: open\nroom: hall\n'), note('status: done\nroom: attic\ndue: 2026-09-01\n'), note('status: open\nroom: cellar\ntags: [mine]\n')))
      .toBe(note('status: done\nroom: cellar\ntags: [mine]\ndue: "2026-09-01"\n'))
  })

  it('leaves one header, with the time of the file and the tags chosen here', () => {
    const joined = joinEditsBlock(`${header('1')}a\nb`, `${header('2')}a\nb\nphone`, `${header('1', 'thought, mine')}a mine\nb`)
    expect(joined).toBe(`${header('2', 'thought, mine')}a mine\nb\nphone`)
  })

  it('leaves one drawing, and it stays whole', () => {
    const joined = joinEditsBlock(`a\n\n${fence('{"v":1}')}\nb`, `x\na\n\n${fence('{"v":2}')}\nb`, `a mine\n\n${fence('{"v":1}')}\nb mine`)
    expect(joined).toBe(`x\na mine\n\n${fence('{"v":2}')}\nb mine`)
  })
})

it('does not double a long note', () => {
  const base = Array.from({ length: 5_000 }, (_, i) => (i % 3 === 0 ? '' : `line ${i}`))
  const [theirs, mine] = [[...base], [...base]]
  theirs[1] = 'theirs'
  theirs.splice(2_500, 0, 'put in')
  theirs[4_990] = 'theirs too'
  mine[5] = 'mine'
  mine.splice(4_000, 1)
  const joined = joinEditsBlock(base.join('\n'), theirs.join('\n'), mine.join('\n')).split('\n')
  expect(joined).toHaveLength(5_000)
  expect(joined).toEqual(expect.arrayContaining(['theirs', 'put in', 'theirs too', 'mine']))
})

it('drops no new line of either side, whatever the two do', () => {
  let seed = 7
  const random = (below: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * below) }
  for (let round = 0; round < 3_000; round += 1) {
    const base = Array.from({ length: random(9) }, () => ['same', '', 'x', `line ${random(5)}`][random(4)])
    const change = (who: string) => {
      const lines = [...base]
      const added: string[] = []
      for (let n = 1 + random(3); n > 0; n -= 1) {
        const word = `${who}${n}`
        const at = random(lines.length + 1)
        const kind = random(3)
        if (kind === 2) { lines.splice(at, 1); continue }
        lines.splice(at, kind, word)
        added.push(word)
      }
      return { text: lines.join('\n'), added: added.filter(word => lines.includes(word)) }
    }
    const [theirs, mine] = [change('theirs'), change('mine')]
    const joined = rebaseBufferOntoWriteBlock({ submitted: base.join('\n'), onDisk: theirs.text, current: mine.text })
    for (const word of [...theirs.added, ...mine.added]) {
      if (joined.split(word).length !== 2) throw new Error(`${word} is there ${joined.split(word).length - 1} times: ${JSON.stringify({ base, theirs: theirs.text, mine: mine.text, joined })}`)
    }
  }
})
