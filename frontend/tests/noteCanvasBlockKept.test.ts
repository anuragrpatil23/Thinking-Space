// New Note's canvas view is gone, but a note saved with it still carries its
// canvas as a fenced block. Opening, editing and saving that note must put the
// block back exactly as it was, and a note holding only a canvas must never
// count as empty. See docs/contracts/DURABILITY.md.

import { describe, expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// Written out rather than built by the serializer: this is what is on disk.
const CANVAS = [
  '```thinkspace-canvas v1',
  '{',
  '  "tiles": [',
  '    {',
  '      "id": "t1",',
  '      "kind": "post-it",',
  '      "x": 120.5,',
  '      "y": 80,',
  '      "text": "naïve — 🌍 \\"quoted\\"\\nsecond line",',
  '      "aFieldThisVersionDoesNotKnow": true',
  '    }',
  '  ]',
  '}',
  '```',
].join('\n')

const FRONTMATTER = [
  '---',
  'uuid: "8f14e45f"',
  'key: "2026-08-22"',
  'title: "2026 08 22"',
  'type: thought',
  'level: 4',
  'status: active',
  'created_at: "2026-08-22T10:00:00.000Z"',
  'updated_at: "2026-08-22T10:00:00.000Z"',
  'tags:',
  '  - thought',
  '---',
  '',
].join('\n')

const vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => vault.fs }))

import { applyEditorBodyBlock, noteEditorBodyBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { applyNoteCanvasToContent, parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'
import { isNoteEmptyBlock, isReapableNoteHuskBlock } from '@/services/lego_blocks/units/noteHuskBlock'
import { readMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { saveThoughtEdit } from '@/services/orchestrators/thoughtsOrch'

/** What New Note does with a note: read it, show the prose, take the edit, save. */
async function openEditSave(path: string, edit: (body: string) => string) {
  const opened = await readMarkdownDocument(path)
  const shown = noteEditorBodyBlock(opened.content, parseNoteCanvasBlock)
  const content = applyEditorBodyBlock(opened.content, edit(shown), {
    parse: parseNoteCanvasBlock,
    apply: applyNoteCanvasToContent,
  })
  await saveThoughtEdit({ path, content, baseMtime: opened.mtime, baseHash: opened.hash })
  return { shown, saved: vault.files.get(path)! }
}

describe('a canvas block in a saved note', () => {
  it.each([
    ['below the prose', 'below', `${FRONTMATTER}Some prose.\n\n${CANVAS}\n`],
    ['between two paragraphs', 'between', `${FRONTMATTER}Some prose.\n\n${CANVAS}\n\nMore prose.\n`],
    ['with no prose', 'alone', `${FRONTMATTER}${CANVAS}\n`],
  ])('is hidden from the editor and survives open and save: %s', async (_label, name, original) => {
    const path = `thoughts/${name}.md`
    await vault.fs.write(path, original)

    const untouched = await openEditSave(path, body => body)
    expect(untouched.shown).not.toContain('thinkspace-canvas')
    expect(untouched.saved).toBe(original)

    const edited = await openEditSave(path, body => `A new first line.\n${body}`)
    expect(edited.saved).toContain('A new first line.')
    expect(edited.saved.split(CANVAS)).toHaveLength(2)
  })

  it('keeps a note with nothing else in it from counting as empty', () => {
    const content = `${FRONTMATTER}${CANVAS}\n`
    expect(noteEditorBodyBlock(content, parseNoteCanvasBlock).trim()).toBe('')
    expect(isNoteEmptyBlock(content)).toBe(false)
    expect(isReapableNoteHuskBlock({ content, filename: '2026-08-22.md' })).toBe(false)
    // The same note without the canvas is the litter the rule is there to remove.
    expect(isReapableNoteHuskBlock({ content: FRONTMATTER, filename: '2026-08-22.md' })).toBe(true)
  })
})
