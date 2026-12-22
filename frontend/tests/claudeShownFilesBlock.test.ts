import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createClaudeShownFilesBlock } from '../electron/src/lego_blocks/claudeShownFilesBlock'

// The rule under test (docs/contracts/SECURITY.md): a session id and a key go
// in, and the only thing read outside the transcripts is a picture that session
// showed, inside Claude Code's temporary folder.

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
let root: string
let temp: string
const log = (id: string) => join(root, 'projects', '-work', `${id}.jsonl`)
const line = (id: string, files: unknown[], more: Record<string, unknown> = {}) =>
  `${JSON.stringify({ type: 'assistant', timestamp: '2026-12-22T10:00:00.000Z', message: { content: [{ type: 'tool_use', id, name: 'SendUserFile', input: { files, caption: 'A sketch' } }] }, ...more })}\n`

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'shown-files-')))
  temp = join(root, 'temp')
  mkdirSync(temp)
  mkdirSync(join(root, 'projects', '-work'), { recursive: true })
  writeFileSync(join(temp, 'one.png'), PNG)
  writeFileSync(join(root, 'private.png'), PNG)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))
const setUp = () => createClaudeShownFilesBlock({ transcriptsDir: () => join(root, 'projects'), tempDir: temp })
const listed = async (block: ReturnType<typeof setUp>, id = A) => { const answer = await block.list(id); return answer.ok ? answer.value : [] }

describe('files a session showed', () => {
  it('lists them in order with what was said, and reads a picture', async () => {
    writeFileSync(log(A), line('t1', [join(temp, 'one.png'), join(temp, 'gone.png')]))
    const block = setUp()
    expect(await listed(block)).toEqual([
      { key: 't1:0', name: 'one.png', caption: 'A sketch', at: '2026-12-22T10:00:00.000Z', canShow: true },
      { key: 't1:1', name: 'gone.png', caption: 'A sketch', at: '2026-12-22T10:00:00.000Z', canShow: false },
    ])
    expect(await block.picture(A, 't1:0')).toEqual({ ok: true, value: `data:image/png;base64,${PNG.toString('base64')}` })
    expect((await block.picture(A, 't1:1')).ok).toBe(false)
  })

  it('finds what is shown later, also when a line was half written at the last look', async () => {
    const second = line('t2', [join(temp, 'one.png')])
    writeFileSync(log(A), line('t1', [join(temp, 'one.png')]) + second.slice(0, 60))
    const block = setUp()
    expect((await listed(block)).map(file => file.key)).toEqual(['t1:0'])
    appendFileSync(log(A), second.slice(60) + second)
    const [first, again] = await Promise.all([listed(block), listed(block)])
    expect(first.map(file => file.key)).toEqual(['t1:0', 't2:0'])
    expect(again).toEqual(first)
  })

  it('never reads outside the temporary folder: by path, by climbing, or through a link', async () => {
    symlinkSync(join(root, 'private.png'), join(temp, 'link.png'))
    symlinkSync(root, join(temp, 'folder'))
    writeFileSync(log(A), line('t1', [join(root, 'private.png'), `${temp}/../private.png`, join(temp, 'link.png'), join(temp, 'folder', 'private.png')]))
    const block = setUp()
    const files = await listed(block)
    expect(files).toHaveLength(4)
    for (const file of files) {
      expect(file.canShow).toBe(false)
      expect((await block.picture(A, file.key)).ok).toBe(false)
    }
  })

  it('reads only pictures, by what is in them and not by their name', async () => {
    writeFileSync(join(temp, 'fake.png'), 'secret words')
    writeFileSync(join(temp, 'page.html'), '<script></script>')
    writeFileSync(join(temp, 'drawing.svg'), '<svg/>')
    writeFileSync(log(A), line('t1', ['fake.png', 'page.html', 'drawing.svg'].map(name => join(temp, name))))
    const block = setUp()
    for (const key of ['t1:0', 't1:1', 't1:2']) expect((await block.picture(A, key)).ok).toBe(false)
  })

  it('takes nothing but a valid id and a key that session has', async () => {
    writeFileSync(log(A), line('t1', [join(temp, 'one.png')]))
    writeFileSync(log(B), line('t9', [join(temp, 'one.png')], { type: 'user' }) + 'not json SendUserFile\n' + line('t8', ['one.png', 7]))
    const block = setUp()
    for (const id of ['../../x', `${A}/..`, 7, null]) expect((await block.list(id)).ok).toBe(false)
    expect(await listed(block, B)).toEqual([])
    expect((await block.picture(B, 't1:0')).ok).toBe(false)
    expect((await block.picture(A, join(temp, 'one.png'))).ok).toBe(false)
    expect(await block.list('cccccccc-3333-4333-8333-333333333333')).toEqual({ ok: true, value: [] })
  })
})
