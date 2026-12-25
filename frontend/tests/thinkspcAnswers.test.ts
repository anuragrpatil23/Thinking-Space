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

describe('what an answer says', () => {
  const project = (name: string) => `project_root: ${name}\n`

  it('search keeps to the project asked for, and says how many there are', async () => {
    const vault = await thinkspc.vault({
      'a.md': nodeText('a', 'Oats', project('farm')), 'b.md': nodeText('b', 'Oats too', project('farm')), 'c.md': nodeText('c', 'Oats elsewhere', project('town')),
    })
    const { json } = await vault.ask(['search', '--query', 'oats', '--projectRoot', 'farm/', '--limit', '1'])
    expect(json.data).toMatchObject({ found: 2, nodes: [{ projectRoot: 'farm' }] })
    expect((await vault.ask(['search', '--query', 'oats', '--limit', '-1'])).json.error.message).toContain('1 or more')
    expect((await vault.ask(['tools.files.list_markdown', '--limit', '2'])).json.data).toEqual({ files: ['a.md', 'b.md'], found: 3 })
  })

  it('a vault that is not there is not an empty one, nor is a parent or a project', async () => {
    const vault = await thinkspc.vault({ 'ai-activity/sessions/Garden/x.md': 'x' })
    const gone = path.join(vault.folder, 'gone')
    for (const command of [['search', '--query', 'oats'], ['write_note', '--path', 'a.md', '--body', 'Words']]) {
      expect(await vault.ask(command, { vaultRoot: gone })).toMatchObject({ code: 1, stderr: expect.stringContaining(`There is no vault at ${gone}`) })
    }
    await expect(fs.stat(gone)).rejects.toThrow()
    expect((await vault.ask(['organizer.node.create', '--type', 'task', '--title', 'Sow', '--parentKey', 'nobody'])).json.error.message).toBe('Parent not found: nobody')
    expect((await vault.ask(['ai_activity.undertakings.list', '--projectId', 'garden-old'])).stdout).toMatch(/^No lines\. These projects have sessions: Garden\./)
    expect((await vault.ask(['ai_activity.undertakings.list', '--projectId', 'Garden', '--section', 'beds'])).stdout).toContain('Garden has no section beds')
  })

  it('takes a path as the disk has it', async () => {
    const vault = await thinkspc.vault({ 'notes/café "one".md': 'Words' })
    expect((await vault.ask(['read_note', '--path', path.join(vault.folder, 'notes/café "one".md')])).json.data).toMatchObject({ exists: true, body: 'Words' })
    await vault.ask(['write_note', '--path', path.join(vault.folder, 'new.md'), '--body', 'New'])
    expect(await vault.read('new.md')).toContain('New')
    const outside = await vault.ask(['write_note', '--path', path.join(vault.folder, '..', 'other.md'), '--body', 'New'])
    expect(outside).toMatchObject({ code: 1, stderr: expect.stringContaining('is not in the vault') })
  })

  it('a tool without its options does its work', async () => {
    const vault = await thinkspc.vault({ 'plain.md': '# Plain\nWords\n', 'talks/one.md': 'By a person' })
    expect((await vault.ask(['tools.excalidraw.preview', '--inputPath', 'plain.md'])).json.data.preview.formatted).toContain('Words')
    expect((await vault.ask(['tools.transcript.preview', '--inputText', '(5s): Hello there'])).json.data.result.preview).toContain('Hello there')
    const empty = await vault.ask(['tools.transcript.clean_save', '--input_text', 'Hello there', '--output_folder', 'talks', '--output_name', 'one'])
    expect(empty).toMatchObject({ code: 1, stdout: expect.stringContaining('No line of this transcript begins with a time') })
    expect(await vault.read('talks/one.md')).toBe('By a person')
  })

  it('leaves out what says nothing, and gives all of it with --json', async () => {
    const vault = await thinkspc.vault({ 'a.md': nodeText('a', 'Oats') })
    const lean = (await vault.ask(['organizer.node.get', '--uuid', 'a'])).json
    expect(Object.keys(lean)).toEqual(['ok', 'capability', 'data'])
    expect(lean.data.node).toMatchObject({ uuid: 'a', key: 'a-key', title: 'Oats', status: 'active', filePath: 'a.md', bodyExcerpt: 'Words.' })
    expect(Object.values(lean.data.node).filter(value => value === '' || (Array.isArray(value) && value.length === 0))).toEqual([])
    expect((await vault.ask(['--json', 'organizer.node.get', '--uuid', 'a'])).json).toMatchObject({ requestId: expect.any(String), data: { node: { searchText: expect.any(String), tags: [] } } })
    expect((await vault.ask(['skill', 'get', '--name', 'sessions', '--json'])).json.data).toMatchObject({ name: 'sessions', contract: expect.any(Object) })
    expect((await vault.ask(['--text', '--brief', 'read_note', '--path', 'a.md'])).stdout).toContain('Words.')
    expect((await vault.ask(['--text', '--brief', 'organizer.node.get', '--uuid', 'b'])).stdout).toBe('There is no such node.\n')
  })
})

describe('something put down quickly', () => {
  it('a thought is a note, with a key of its own', async () => {
    const vault = await thinkspc.vault({})
    for (const folder of ['one', 'two']) await vault.ask(['thoughts.create', '--folder_path', folder, '--filename', 'rain', '--content', 'It rained'])
    expect(await vault.read('one/rain.md')).toContain('key: rain\n')
    expect(await vault.read('two/rain.md')).toContain('key: rain-2\n')
  })

  it('the day\'s insights go on in the note they are in', async () => {
    const vault = await thinkspc.vault({})
    const [first, second] = [await vault.ask(['daily.log_insight', '--insights', '["One"]']), await vault.ask(['daily.log_insight', '--insights', '["Two"]'])]
    expect(second.json.data).toMatchObject({ output_path: first.json.data.output_path, was_created: false })
  })

  it('a todo goes into a day', async () => {
    const vault = await thinkspc.vault({})
    expect((await vault.ask(['todos.create', '--folderPath', 'todos', '--date', 'tomorrow', '--items', 'Sow'])).json.error.message).toContain('YYYY-MM-DD')
    expect((await vault.ask(['todos.create', '--folderPath', 'todos', '--date', '2026-12-25', '--items', '["Sow, then water","Rake"]'])).json.data.items_added).toBe(2)
    expect(await vault.read('todos/2026-12-25.md')).toContain('- [ ] Sow, then water\n- [ ] Rake')
    expect((await vault.ask(['todos.toggle', '--filePath', 'todos/2026-12-25.md', '--lineNumber', '400'])).code).toBe(1)
  })
})
