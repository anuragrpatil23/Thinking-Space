// @vitest-environment node
// The order a person gives a folder's files (docs/contracts/DURABILITY.md). What must never
// happen: words of a note change, or an order nobody touched is lost.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NodeVaultFS } from '../scripts/agent/capabilityRunner'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { updateSortOrderInContentBlock, writeNotebookOrderBlock } from '@/services/lego_blocks/integrations/notebookOrderBlock'
import { readNotebookSidecarBlock } from '@/services/lego_blocks/integrations/notebookSidecarBlock'

describe('a note’s place in its frontmatter', () => {
  it('changes one line and nothing else', () => {
    expect(updateSortOrderInContentBlock('Words\n', 2)).toBe('---\nsort_order: 2\n---\nWords\n')
    expect(updateSortOrderInContentBlock('---\ntitle: A\nodd: [1, 2]\n---\n\nWords\n', 2)).toBe('---\ntitle: A\nodd: [1, 2]\nsort_order: 2\n---\n\nWords\n')
    expect(updateSortOrderInContentBlock('---\nsort_order: 9\ntitle: A\n---\nsort_order: words\n', 2)).toBe('---\nsort_order: 2\ntitle: A\n---\nsort_order: words\n')
    expect(updateSortOrderInContentBlock('---\r\ntitle: A\r\n---\r\nWords\r\n', 2)).toBe('---\r\ntitle: A\r\nsort_order: 2\r\n---\r\nWords\r\n')
  })

  it('keeps every word of a note that only looks as if it had frontmatter', () => {
    for (const note of [
      '--- A heading of dashes\nWords\n---\nMore\n',
      '----\nWords\n---\n',
      '\n---\n\nA thought between two lines.\n\n---\nMore\n',
      '---\nNo end\n',
    ]) expect(updateSortOrderInContentBlock(note, 1).endsWith(note), note).toBe(true)
  })
})

describe('the order of a folder', () => {
  let vault: string
  const at = (name: string) => join(vault, 'book', name)
  const text = (name: string) => readFileSync(at(name), 'utf-8')
  const save = (...names: string[]) => writeNotebookOrderBlock('book', names.map(name => `book/${name}`))

  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), 'notebook-order-'))
    mkdirSync(join(vault, 'book'))
    for (const name of ['a.md', 'b.md', 'c.md']) writeFileSync(at(name), `${name}\n`)
    resetVaultFSInstance()
    setVaultFSInstance(new NodeVaultFS(vault))
  })
  afterEach(() => {
    resetVaultFSInstance()
    rmSync(vault, { recursive: true, force: true })
  })

  it('is read back as it was given, and each note knows its place', async () => {
    await save('c.md', 'a sketch: two.excalidraw', 'a.md', 'b.md')
    expect(await readNotebookSidecarBlock('book')).toEqual(['c.md', 'a sketch: two.excalidraw', 'a.md', 'b.md'])
    expect(text('a.md')).toBe('---\nsort_order: 3\n---\na.md\n')
  })

  it('keeps the place of files a search did not show', async () => {
    await save('c.md', 'b.md', 'a.md')
    await save('a.md', 'c.md')
    expect(await readNotebookSidecarBlock('book')).toEqual(['a.md', 'b.md', 'c.md'])
    expect(text('c.md')).toContain('sort_order: 3')
  })

  it('keeps what else stands in its file', async () => {
    writeFileSync(at('.notebook.yaml'), '# mine\ncover: a.png\norder:\n  - a.md\n  - b.md\nlast: yes\n')
    await save('b.md', 'a.md')
    expect(text('.notebook.yaml')).toBe('# mine\ncover: a.png\norder:\n  - b.md\n  - a.md\nlast: yes\n')
  })

  it('writes nothing when its file is there and cannot be read or made out', async () => {
    mkdirSync(at('.notebook.yaml'))
    await expect(save('b.md', 'a.md')).rejects.toThrow()
    rmSync(at('.notebook.yaml'), { recursive: true })
    writeFileSync(at('.notebook.yaml'), 'order: [a.md, b.md]\n')
    await expect(save('b.md', 'a.md')).rejects.toThrow('nothing was changed')
    expect(text('.notebook.yaml')).toBe('order: [a.md, b.md]\n')
    expect(text('a.md')).toBe('a.md\n')
  })
})
