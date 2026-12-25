import fs from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildThinkspc, nodeText } from './helpers/builtThinkspcBlock'

let thinkspc: Awaited<ReturnType<typeof buildThinkspc>>
beforeAll(async () => { thinkspc = await buildThinkspc() }, 30_000)
afterAll(() => thinkspc.remove())

const titles = (answer: { json: any }) => answer.json.data.nodes.map((node: { title: string }) => node.title).sort()

describe('the notes index between two commands', () => {
  it('reads only what changed since, and knows all of it', async () => {
    const vault = await thinkspc.vault({ 'a.md': nodeText('a', 'Oats'), 'b.md': nodeText('b', 'Beans'), 'c.md': nodeText('c', 'Corn') })
    expect(titles(await vault.ask(['organizer.nodes.list_all']))).toEqual(['Beans', 'Corn', 'Oats'])

    // Same time and size, other words: seen only by a command that reads the note though nothing says it changed
    const { atime, mtime } = await fs.stat(path.join(vault.folder, 'a.md'))
    await vault.put('a.md', nodeText('a', 'Peas'))
    await fs.utimes(path.join(vault.folder, 'a.md'), atime, mtime)
    await vault.put('b.md', nodeText('b', 'Broad beans'))
    await fs.rm(path.join(vault.folder, 'c.md'))
    await vault.put('d.md', nodeText('d', 'Dill'))
    for (const time of ['first', 'second']) expect(titles(await vault.ask(['organizer.nodes.list_all'])), time).toEqual(['Broad beans', 'Dill', 'Oats'])
  })

  it('has a parent in another project', async () => {
    const vault = await thinkspc.vault({ 'one/epic.md': nodeText('epic', 'Harvest', 'project_root: one\n') })
    const made = await vault.ask(['organizer.node.create', '--type', 'task', '--title', 'Sow', '--projectRoot', 'two', '--parentKey', 'epic-key'])
    expect(await vault.read(made.json.data.node.filePath)).toContain('[[one/epic')
    expect(titles(await vault.ask(['organizer.nodes.list_all']))).toHaveLength(2)
  })
})
