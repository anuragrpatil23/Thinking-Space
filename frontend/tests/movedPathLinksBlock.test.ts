import { describe, expect, it } from 'vitest'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { joinLinkPathBlock, normalizeLinkPathBlock, relativeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'

const FILES = ['notes/home.md', 'notes/old/plan.md', 'notes/old/pic.png', 'other/plan-b.md']
/** What `notes/home.md` says once `from` is called `to`. */
const after = (text: string, from = 'notes/old', to = 'archive/new') => rewriteMovedPathsInMarkdownBlock(text, 'notes/home.md', from, to, FILES)

describe('links after a move', () => {
  it('keeps each wikilink in the form it was written in', () => {
    expect(after('[[notes/old/plan]]')).toBe('[[archive/new/plan]]')
    expect(after('[[notes/old/plan.md]]')).toBe('[[archive/new/plan.md]]')
    expect(after('[[./old/plan]]')).toBe('[[../archive/new/plan]]')
    expect(after('![[notes/old/pic.png]]')).toBe('![[archive/new/pic.png]]')
    expect(after('[[plan]]', 'notes/old/plan.md', 'notes/old/idea.md')).toBe('[[idea]]')
  })

  it('keeps the heading, the block and the other name', () => {
    expect(after('[[notes/old/plan#Next steps|the plan]]')).toBe('[[archive/new/plan#Next steps|the plan]]')
    expect(after('[[notes/old/plan#^a1]]')).toBe('[[archive/new/plan#^a1]]')
  })

  it('keeps the bar of a table cell, which is written \\|', () => {
    expect(after('| [[notes/old/plan\\|the plan]] | ![[notes/old/pic.png\\|200]] |')).toBe('| [[archive/new/plan\\|the plan]] | ![[archive/new/pic.png\\|200]] |')
    // A bare name stays one: it leads to the note wherever that is
    expect(after('| [[plan\\|x]] |')).toBe('| [[plan\\|x]] |')
  })

  it('writes a % of the new name so that the link can be read', () => {
    expect(after('[p](old/plan.md)', 'notes/old/plan.md', 'notes/old/50% of it.md')).toBe('[p](old/50%25%20of%20it.md)')
  })

  it('knows a file by its name however its accents are kept', () => {
    const file = 'notes/Cafe\u0301.md' // as macOS and its archives had it
    const words = '[[Caf\u00e9]] [x](notes/Caf%C3%A9.md) [y](notes/Caf\u00e9.md)'
    expect(extractLinksFromContentBlock(words, 'a.md', [file]).map(link => link.targetFilePath)).toEqual([file, file, file])
    expect(rewriteMovedPathsInMarkdownBlock(words, 'a.md', file, 'notes/Tea.md', [file])).toBe('[[Tea]] [x](notes/Tea.md) [y](notes/Tea.md)')
  })

  it('follows markdown links, with their heading, title and brackets', () => {
    expect(after('[p](old/plan.md#next "A title")')).toBe('[p](../archive/new/plan.md#next "A title")')
    expect(after('![p](/notes/old/pic.png)')).toBe('![p](/archive/new/pic.png)')
    expect(after('[p](<old/plan.md>)')).toBe('[p](<../archive/new/plan.md>)')
  })

  it('follows paths in the frontmatter, with their quotes and comment', () => {
    expect(after('---\nsource: "notes/old/plan.md" # why\nfiles:\n  - notes/old/pic.png\ntitle: Old plans\n---\nbody\n'))
      .toBe('---\nsource: "archive/new/plan.md" # why\nfiles:\n  - archive/new/pic.png\ntitle: Old plans\n---\nbody\n')
  })

  it('reads a note that moved along from where it was, and writes its links for where it is', () => {
    const inside = (text: string, to: string) => rewriteMovedPathsInMarkdownBlock(text, 'notes/old/home.md', 'notes/old', to, FILES)
    expect(inside('[[notes/old/plan]] [[./plan]] [p](plan.md) ![](/notes/old/pic.png)', 'archive/deep/new')).toBe('[[archive/deep/new/plan]] [[./plan]] [p](plan.md) ![](/archive/deep/new/pic.png)')
    expect(inside('---\nsource: ./plan.md\n---\n', 'archive/new')).toBe('---\nsource: ./plan.md\n---\n')
  })

  it('leaves everything else as it is', () => {
    const text = '---\ntitle: x\n---\n[[plan-b]] [[nowhere]] [w](https://a.b/notes/old/plan.md) [h](#old) notes/old/plan.md\r\n'
    expect(after(text)).toBe(text)
  })
})

describe('link paths', () => {
  it('work out dots and slashes', () => {
    expect(normalizeLinkPathBlock(' ./a\\b/../c/ ')).toBe('a/c')
    expect(normalizeLinkPathBlock('../../a')).toBe('a')
    expect(joinLinkPathBlock('a/b', '../c.md')).toBe('a/c.md')
    expect(relativeLinkPathBlock('A/b/c', 'a/d.md')).toBe('../../d.md')
  })
})
