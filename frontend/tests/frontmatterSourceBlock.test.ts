import { describe, expect, it } from 'vitest'
import { buildFrontmatterMetaState, frontmatterSourceBlock } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { readMemorizedSessions } from '@/services/lego_blocks/units/memorizedSessionsBlock'

const YAML = 'title: A\ntags: [x, y]\nmemorized_sessions:\n  - 2026-01-02\n  - date: "2026-01-03"\n    started_at: "2026-01-03T10:00:00Z"'

describe('frontmatterSourceBlock', () => {
  it.each([
    ['an ordinary note', `---\n${YAML}\n---\nbody\n`],
    ['a rule in the body', `---\n${YAML}\n---\nbody\n\n---\n\nmore\n`],
    ['CRLF line endings', `---\n${YAML}\n---\nbody\n`.replace(/\n/g, '\r\n')],
    ['blank lines before the frontmatter', `\n\n---\n${YAML}\n---\nbody\n`],
    ['spaces after the closing fence', `---\n${YAML}\n---  \nbody\n`],
    ['spaces after the closing fence and a rule later', `---\n${YAML}\n---  \nbody\n---\nmore\n`],
    ['spaces after the opening fence', `---  \n${YAML}\n---\nbody\n`],
    ['an unclosed fence', `---\n${YAML}\nbody\n`],
    ['broken YAML', '---\ntitle: [\n---\nbody\n'],
    ['empty frontmatter', '---\n---\nbody\n'],
    ['no frontmatter', '# Title\n\n---\n\nbody\n'],
    ['nothing', ''],
  ])('gives both parsers the same answer as the whole note: %s', (_label, note) => {
    const source = frontmatterSourceBlock(note)
    expect(buildFrontmatterMetaState(source)).toEqual(buildFrontmatterMetaState(note))
    expect(readMemorizedSessions(source)).toEqual(readMemorizedSessions(note))
  })

  it('does not change while the body is typed in', () => {
    expect(frontmatterSourceBlock(`---\n${YAML}\n---\nbody`)).toBe(frontmatterSourceBlock(`---\n${YAML}\n---\nbody, longer`))
  })
})
