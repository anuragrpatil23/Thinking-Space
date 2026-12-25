import { describe, expect, it, vi } from 'vitest'

import { patchNoteFrontmatterBlock } from '@/services/lego_blocks/integrations/aiSynthesisInfraBlock'
import { healWikiLinksForNote } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { appendMemorizedSession } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import { rewriteNoteBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import { parseNote, type YAMLNote } from '@/services/lego_blocks/units/yamlNoteBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// A note the app changes one property of keeps every other line as the person wrote it.
const NOTE = `---
# lamps by room
uuid: 1f0c
title: Lamps
date: 2026-08-01
version: 1.10
tags: work
aliases:
- the lamp   # its old name
- 'it''s lit'
empty:
note: |
  first

  # not a comment
"quoted key": 5

created_at: 2026-08-01
updated_at: 2026-08-02T10:00:00.000Z
---


Warm light.
`

function changed(content: string, change: (fields: Record<string, unknown>) => void, body?: string): string {
  const note = parseNote(content) as YAMLNote
  change(note.frontmatter as unknown as Record<string, unknown>)
  if (body !== undefined) note.body = body
  return rewriteNoteBlock(content, note)
}

describe('a note written again', () => {
  it('has only the changed property on new lines', () => {
    expect(changed(NOTE, (fields) => { fields.title = 'Lamps: all' })).toBe(NOTE.replace('title: Lamps', 'title: "Lamps: all"'))
    expect(changed(NOTE, () => undefined)).toBe(NOTE)
  })

  it('gets new properties at the end, and loses the ones that were taken away', () => {
    const next = changed(NOTE, (fields) => { fields.parent = 'rooms'; delete fields.aliases; fields.priority = null })
    expect(next).toBe(NOTE
      .replace("aliases:\n- the lamp   # its old name\n- 'it''s lit'\n", '')
      .replace('10:00:00.000Z\n', '10:00:00.000Z\nparent: rooms\n'))
  })

  it('writes no moment into a note that says none, however long the change took, but keeps one that was set', () => {
    vi.useFakeTimers({ now: Date.parse('2026-08-03T10:00:00Z') })
    try {
      const bare = '---\ntitle: Lamps\n---\nWarm.\n'
      const note = parseNote(bare) as YAMLNote
      vi.advanceTimersByTime(120_000)
      expect(rewriteNoteBlock(bare, note)).toBe(bare)
      note.frontmatter.updated_at = new Date().toISOString()
      expect(rewriteNoteBlock(bare, note)).toBe('---\ntitle: Lamps\nupdated_at: "2026-08-03T10:02:00.000Z"\n---\nWarm.\n')
    } finally { vi.useRealTimers() }
  })

  it('keeps Windows line ends, and takes a new text', () => {
    const windows = NOTE.replace(/\n/g, '\r\n')
    expect(changed(windows, (fields) => { fields.title = 'Desk' })).toBe(NOTE.replace('title: Lamps', 'title: Desk').replace(/\n/g, '\r\n'))
    expect(changed(NOTE, () => undefined, 'Cold light.\n')).toBe(NOTE.replace('Warm', 'Cold'))
    expect(changed('---\ntitle: Lamps\n---', () => undefined, 'New.\n')).toBe('---\ntitle: Lamps\n---\n\nNew.\n')
  })

  it('is still written when its properties stand on one line', () => {
    const next = changed('---\n{title: Lamps, room: hall}\n---\nText\n', (fields) => { fields.title = 'Desk' })
    expect(parseNote(next)?.frontmatter).toMatchObject({ title: 'Desk', room: 'hall' })
    expect(next).toContain('Text\n')
  })
})

describe('who writes notes again', () => {
  it('memorizing keeps the date a date and the tag', () => {
    const next = appendMemorizedSession(NOTE, new Date('2026-08-03T09:00:00Z'), new Date('2026-08-03T09:10:00Z'))!
    expect(next).toContain('\ndate: 2026-08-01\n')
    expect(next).toContain('\ntags: work\n')
    expect(next).toContain('memorized_sessions:\n')
  })

  it('mending the links of a note adds the links and nothing else', async () => {
    const vault = createMemoryVaultFsBlock()
    const content = NOTE.replace('title: Lamps\n', 'title: Lamps\nderived_from:\n  - rooms/Hall.md\n')
    vault.files.set('Lamps.md', content)
    await healWikiLinksForNote(vault.fs, 'Lamps.md', parseNote(content)!, content, new Map())
    const written = String(vault.files.get('Lamps.md'))
    expect(written).toContain('wiki_links:\n')
    expect(written.replace(/wiki_links:\n(?: +- .*\n)+/, '')).toBe(content)
  })

  it('an assistant setting one property leaves the rest', async () => {
    const vault = createMemoryVaultFsBlock()
    vault.files.set('Lamps.md', NOTE)
    await patchNoteFrontmatterBlock(vault.fs, { path: 'Lamps.md', set: { title: 'Desk' } })
    expect(vault.files.get('Lamps.md')).toBe(NOTE.replace('title: Lamps', 'title: Desk'))
  })
})
