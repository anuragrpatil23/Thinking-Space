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

describe('a command that did not do what was asked', () => {
  it('says so, ends with 1 and changes nothing', async () => {
    const vault = await thinkspc.vault({ 'a.md': nodeText('a', 'Oats') })
    const before = await vault.read('a.md')
    for (const [typed, words] of [
      ['organizer.node.update --uuid a --stauts completed', 'has no --stauts. It takes --uuid, --title'],
      ['organizer.node.update --uuid a --status finished', 'Invalid status: finished. It is one of active'],
      ['organizer.node.update --uuid a --priority hihg', 'Invalid priority: hihg'],
      ['organizer.node.update --uuid a --extra-ticket X-1', 'a node has one of that name'],
      ['organizer.node.update --uuid a --title --description Words', 'Missing value for --title'],
      ['organizer.node.update --uuid a --title One --title Two', '--title is given twice'],
      ['task.update_status --uuid a --taskStatus finsihed', 'Invalid taskStatus: finsihed'],
      ['done --uuid nobody', 'Node not found: nobody'],
      ['search --query oats --lmit 2', 'has no --lmit'],
      ['write_note --path b.md --body Words --overwite', 'has no --overwite'],
      ['skill list --all yes', 'It takes none.'],
      ['settings list --prfile x', 'has no --prfile'],
      ['read_note --path ../a.md', 'Path traversal detected'],
    ]) {
      const { code, stdout, stderr } = await vault.ask(typed.split(' '))
      expect({ typed, code, said: `${stdout}${stderr}` }).toEqual({ typed, code: 1, said: expect.stringContaining(words) })
    }
    expect(await vault.read('a.md')).toBe(before)
    await expect(vault.read('b.md')).rejects.toThrow()
  })

  it('a payload is answered, and ends with 0 for the app that reads it', async () => {
    const vault = await thinkspc.vault({})
    const answer = await vault.ask(['--json', 'invoke'], { stdin: JSON.stringify({ vaultRoot: vault.folder, request: { capability: 'comment.add', input: { uuid: 'nobody', text: 'Hi' }, actor: { kind: 'agent' } } }) })
    expect(answer).toMatchObject({ code: 0, json: { ok: false, error: { message: 'Node not found: nobody' } } })
  })

  it('a value that begins with a dash is a value', async () => {
    const vault = await thinkspc.vault({ 'a.md': nodeText('a', 'Oats') })
    expect((await vault.ask(['comment.add', '--uuid', 'a', '--text', '- a list'])).code).toBe(0)
    expect((await vault.ask(['comment.add', '--uuid', 'a', '--text=--title is a flag'])).code).toBe(0)
    expect(await vault.read('a.md')).toMatch(/- a list[\s\S]*--title is a flag/)
  })
})

describe('several agents at one note at the same moment', () => {
  it('keeps what each of them wrote', async () => {
    const vault = await thinkspc.vault({ 'a.md': nodeText('a', 'Oats') })
    await vault.ask(['organizer.nodes.list_all'])
    const said = await Promise.all(['one', 'two', 'three', 'four'].map(word => vault.ask(['comment.add', '--uuid', 'a', '--text', `Comment ${word}`])))
    const text = await vault.read('a.md')
    for (const [at, word] of ['one', 'two', 'three', 'four'].entries()) expect(text.includes(`Comment ${word}`), word).toBe(said[at].code === 0)
    expect(said.map(({ code }) => code)).toEqual([0, 0, 0, 0])
    expect((await vault.read('.thinking-space/audit/capability-audit.log')).match(/comment\.add/g)).toHaveLength(4)
  })

  it('makes a new note for one, and tells the others', async () => {
    const vault = await thinkspc.vault({})
    const said = await Promise.all([1, 2, 3, 4].map(at => vault.ask(['write_note', '--path', 'new/plan.md', '--body', `By ${at}`])))
    const made = said.flatMap(({ code }, at) => (code === 0 ? [at + 1] : []))
    expect(made).toHaveLength(1)
    expect(await vault.read('new/plan.md')).toContain(`By ${made[0]}`)
  })
})
