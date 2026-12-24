// @vitest-environment jsdom
import { EditorView } from '@codemirror/view'
import { beforeEach, expect, it, vi } from 'vitest'
import { dropFilesInNoteBlock, droppedFilesBlock, droppedNameBlock } from '@/components/lego_blocks/units/dropFilesInNoteBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const written = new Map<string, number>()
let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => ({ ...vault.fs, exists: async (path: string) => written.has(path) || vault.fs.exists(path), writeBytes: async (path: string, data: Uint8Array) => { written.set(path, data.length) } }),
}))
const file = (name: string, type: string) => Object.assign(new File(['abc'], name, { type }), { arrayBuffer: async () => new ArrayBuffer(3) })
const list = (...files: File[]) => ({ files: files as unknown as FileList })

beforeEach(() => { written.clear(); vault = createMemoryVaultFsBlock({}) })

it('a picture and a paper go beside the note, never over one that is there, with links where they were dropped', async () => {
  written.set('work/assets/Plan.pdf', 9)
  const view = new EditorView({ doc: 'Before after' })
  await dropFilesInNoteBlock([file('Moon.png', 'image/png'), file('Plan.pdf', 'application/pdf')], view, 'work/Note.md', 7)
  expect(view.state.doc.toString()).toBe('Before ![[assets/Moon.png]]\n[[assets/Plan 2.pdf]]\nafter')
  expect([...written]).toEqual([['work/assets/Plan.pdf', 9], ['work/assets/Moon.png', 3], ['work/assets/Plan 2.pdf', 3]])
})

it('text goes in as text, by the editor itself', () => {
  expect(droppedFilesBlock(list(file('a.txt', 'text/plain'), file('b.md', '')))).toEqual([])
  expect(droppedFilesBlock(list(file('a.txt', 'text/plain'), file('b.png', 'image/png')))).toHaveLength(2)
  expect(droppedFilesBlock(null)).toEqual([])
})

it('a name cannot leave the folder or break the link', () => {
  expect([droppedNameBlock('../../x.png'), droppedNameBlock('a [1]|b#c.pdf'), droppedNameBlock('...')]).toEqual(['x.png', 'a 1 b c.pdf', 'file'])
})
