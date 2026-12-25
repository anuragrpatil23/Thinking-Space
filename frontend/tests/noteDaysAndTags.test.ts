import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveFrontmatterDatesBlock } from '@/services/lego_blocks/units/frontmatterDatesBlock'
import { readMemorizedSessions } from '@/services/lego_blocks/units/memorizedSessionsBlock'
import { buildFrontmatterMetaState } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { parseNote } from '@/services/lego_blocks/units/yamlNoteBlock'

const zone = process.env.TZ
beforeEach(() => { process.env.TZ = 'America/New_York' })
afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

describe('the dates and tags a note says it has', () => {
  it.each(['created: 2026-08-01', 'created: "2026-08-01"'])('%s is that day in America too', (line) => {
    expect(resolveFrontmatterDatesBlock(`---\n${line}\n---\n`).created?.toDateString()).toBe('Sat Aug 01 2026')
  })

  it('a moment stays that moment', () => {
    expect(resolveFrontmatterDatesBlock('---\ncreated: 2026-08-01T10:30:00Z\n---\n').created?.toISOString()).toBe('2026-08-01T10:30:00.000Z')
    expect(parseNote('---\ncreated_at: 2026-08-01T10:30:00Z\n---\n')?.frontmatter.created_at).toBe('2026-08-01T10:30:00Z')
  })

  it.each([['work', ['work']], ['work, home', ['work', 'home']], ['[work, 2026]', ['work', '2026']], ['', undefined]])('tags: %s', (written, tags) => {
    expect(parseNote(`---\ntags: ${written}\n---\n`)?.frontmatter.tags).toEqual(tags)
  })

  it('the times it was memorized are read as Obsidian writes them, without quotes', () => {
    const note = '---\nmemorized_sessions:\n  - 2026-07-30\n  - date: 2026-08-01\n    started_at: 2026-08-01T10:30:00.000Z\n    ended_at: 2026-08-01T10:40:00.000Z\n---\n'
    expect(readMemorizedSessions(note)).toEqual([
      { date: '2026-07-30' },
      { date: '2026-08-01', startedAt: '2026-08-01T10:30:00.000Z', endedAt: '2026-08-01T10:40:00.000Z' },
    ])
  })

  it('its properties are listed as they stand in the file', () => {
    expect(buildFrontmatterMetaState('---\nday: 2026-08-01\nversion: 1.10\nroom: hall\nlit: true\n---\n').entries.map(({ value }) => value))
      .toEqual(['2026-08-01', '1.10', 'hall', 'true'])
  })
})
