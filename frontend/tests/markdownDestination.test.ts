// Markdown links to files whose names have spaces, round brackets or letters like é: they are found, and still
// lead there after a rename.
import { expect, it } from 'vitest'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { classifyMarkdownLinkTargetBlock } from '@/services/lego_blocks/units/markdownLinkTargetBlock'

const files = ['a/n.md', 'a/My note.md', 'a/b.md', 'a/Plan (2).md', 'a/café.md', 'a/50%20off.md']
const after = (text: string, from: string, to: string, note = 'a/n.md') => rewriteMovedPathsInMarkdownBlock(text, note, from, to, files, new Set(files))

it.each([
  ['[x](My%20note.md)', 'a/My note.md', 'a/New name.md', '[x](New%20name.md)'],
  ['[x](/a/My%20note.md#top)', 'a/My note.md', 'a/New.md', '[x](/a/New.md#top)'],
  ['![x](<My note.md>)', 'a/My note.md', 'c/My note.md', '![x](<../c/My note.md>)'],
  ['[x](<My note.md#top> "title")', 'a/My note.md', 'a/New name.md', '[x](<New name.md#top> "title")'],
  ['[x](My note.md)', 'a/My note.md', 'a/New.md', '[x](New.md)'],
  ['[x](b.md "a (title)")', 'a/b.md', 'a/New name.md', '[x](New%20name.md "a (title)")'],
  ['[x](Plan%20(2).md)', 'a/Plan (2).md', 'a/Plan (3).md', '[x](Plan%20%283%29.md)'],
  ['[x](<Plan (2).md>)', 'a/Plan (2).md', 'a/Plan.md', '[x](<Plan.md>)'],
  ['[x](caf%C3%A9.md)', 'a/café.md', 'a/thé.md', '[x](th%C3%A9.md)'],
  ['[x](café.md)', 'a/café.md', 'a/thé noir.md', '[x](thé%20noir.md)'],
  ['[x](50%20off.md)', 'a/50%20off.md', 'a/b2.md', '[x](b2.md)'],
])('%s follows', (text, from, to, expected) => {
  expect(extractLinksFromContentBlock(text, 'a/n.md', files).map(link => link.targetFilePath)).toEqual([from])
  expect(after(text, from, to)).toBe(expected)
  const written = /\]\((?:<([^>]*)>|([^\s)]+))/.exec(expected)!
  const target = classifyMarkdownLinkTargetBlock(written[1] ?? written[2])
  expect(target.kind === 'vault' && to.endsWith(target.path.replace('../', '').replace(/^\//, ''))).toBe(true)
})

it.each(['[x](https://a.b/My%20note.md)', '[x](#My%20note.md)', '[x](other%20one.md)', '[x]()', '[x](<>)', 'f[0](b)(c)'])('%s is left as it is', (text) => {
  expect(after(text, 'a/My note.md', 'a/c.md')).toBe(text)
})

it('in a note that moves itself, links to what stays follow too', () => {
  expect(after('[x](My%20note.md) and [y](<My note.md>)', 'a/n.md', 'c/n.md')).toBe('[x](../a/My%20note.md) and [y](<../a/My note.md>)')
})
