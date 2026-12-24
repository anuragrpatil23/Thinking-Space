import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { transcriptLinesBlock } from '../electron/src/lego_blocks/transcriptLineBlock'
import { readTranscriptPieceBlock } from '../electron/src/lego_blocks/transcriptPieceBlock'

// A line may lose what no one asks for, and nothing else.

const LONG = 'a "quoted" word, a back\\slash\\ and "type":"user" — 東京\n'.repeat(400)
const known = { type: 'mode', sessionId: 's1', cwd: '/made/up' }
const bytes = (line: unknown) => Buffer.from(JSON.stringify(line))
/** The line as it comes back once the session and its folder are known. */
function read(line: unknown): unknown {
  const take = transcriptLinesBlock('claude')
  take(bytes(known))
  const text = take(bytes(line))
  return text === null ? null : JSON.parse(text)
}
const result = { type: 'tool_result', tool_use_id: 't1', content: LONG }

describe('one line of a transcript', () => {
  it('empties the long texts of a tool result and keeps the rest of the line', () => {
    const rest = { uuid: 'u1', timestamp: '2026-12-18T09:00:00Z', isMeta: true, permissionDecision: { source: 'user_temporary' } }
    const line = { type: 'user', toolUseResult: { stdout: LONG }, message: { role: 'user', content: [result] }, ...rest }
    expect(read(line)).toEqual({ type: 'user', toolUseResult: { stdout: '' }, message: { role: 'user', content: [{ ...result, content: '' }] }, ...rest })
  })

  it('keeps every word a person said, also beside a tool result', () => {
    for (const content of [LONG, [{ type: 'text', text: LONG }], [result, { type: 'text', text: LONG }], [result, LONG]]) {
      const line = { type: 'user', message: { role: 'user', content } }
      expect(read(line)).toEqual(line)
    }
  })

  it('empties the pictures beside a person\'s words, and only those', () => {
    const picture = (data: string) => ({ type: 'image', source: { type: 'base64', data } })
    const line = (data: string) => ({ type: 'user', message: { content: [picture(data), { type: 'text', text: LONG }] } })
    expect(read(line('A'.repeat(9000)))).toEqual(line(''))
  })

  it('empties what an agent wrote, but not where it starts something in the background', () => {
    const line = (input: object, name = 'Bash') => ({ type: 'assistant', requestId: 'r1', message: { model: 'm', usage: { input_tokens: 3 }, content: [{ type: 'tool_use', id: 't2', name, input }] } })
    expect(read(line({ file_path: '/made/up/a.md', content: LONG }, 'Write'))).toEqual(line({ file_path: '/made/up/a.md', content: '' }, 'Write'))
    for (const whole of [line({ command: LONG, run_in_background: true }), line({ prompt: LONG }, 'Agent'), line({ prompt: LONG }, 'Task')]) expect(read(whole)).toEqual(whole)
  })

  it('leaves out other kinds only once the session and its folder are known', () => {
    const line = { type: 'api-request', sessionId: 's1', cwd: '/made/up', body: LONG }
    expect(read(line)).toBeNull()
    const take = transcriptLinesBlock('claude')
    expect(take(bytes({ type: 'summary', sessionId: 's1' }))).not.toBeNull()
    expect(take(bytes(line))).toBe(JSON.stringify(line))
    expect(take(bytes(line))).toBeNull()
    expect(read({ type: 'ai-title', aiTitle: 'Tides' })).toEqual({ type: 'ai-title', aiTitle: 'Tides' })
  })

  it('keeps a line whose kind it cannot tell, and Codex lines as they are', () => {
    const spaced = '{"type": "user", "message": {"content": "hello"}}'
    const take = transcriptLinesBlock('claude')
    take(bytes(known))
    expect(take(Buffer.from(spaced))).toBe(spaced)
    const line = { type: 'response_item', payload: { output: LONG } }
    expect(transcriptLinesBlock('codex')(bytes(line))).toBe(JSON.stringify(line))
  })
})

describe('a piece without the lines nobody reads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'line-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 's.jsonl')
  const said = JSON.stringify({ type: 'user', sessionId: 's1', cwd: '/made/up', message: { content: 'hello — 東京' } })
  const other = JSON.stringify({ type: 'api-request', body: LONG })

  it('says where it ended in the file, whatever was left out', async () => {
    writeFileSync(file, `${said}\n${other}\n${other}\n`)
    expect(await readTranscriptPieceBlock(file, 0, 'claude')).toEqual({ text: `${said}\n`, next: null, end: statSync(file).size, isCut: false })
  })

  it('leaves a half-written last line for the next time', async () => {
    writeFileSync(file, `${said}\n${said.slice(0, 40)}`)
    expect(await readTranscriptPieceBlock(file, 0, 'claude')).toMatchObject({ text: `${said}\n`, end: Buffer.byteLength(said) + 1 })
  })

  it('takes a finished last line without a line end, and goes on after it', async () => {
    writeFileSync(file, `${said}\n${said}`)
    const { end } = await readTranscriptPieceBlock(file, 0, 'claude')
    expect(end).toBe(statSync(file).size)
    writeFileSync(file, `${said}\n${said}\n${said}\n`)
    expect(await readTranscriptPieceBlock(file, end, 'claude')).toMatchObject({ text: `${said}\n`, isCut: false })
  })

  it('leaves out the rest of a line it starts inside of, and says so', async () => {
    writeFileSync(file, `${other}\n${said}\n`)
    expect(await readTranscriptPieceBlock(file, 50, 'claude')).toMatchObject({ text: `${said}\n`, isCut: true })
    expect(await readTranscriptPieceBlock(file, Buffer.byteLength(other) + 1, 'claude')).toMatchObject({ text: `${said}\n`, isCut: false })
  })

  it('reads a line longer than a piece to its end, and several files at once each to its own', async () => {
    const files = Array.from({ length: 5 }, (_, n) => join(dir, `${n}.jsonl`))
    const lineOf = (n: number) => JSON.stringify({ type: 'user', sessionId: `s${n}`, cwd: '/made/up', message: { content: `${n} `.repeat(3000 + n) } })
    files.forEach((each, n) => writeFileSync(each, `${lineOf(n)}\n${said}\n`))
    const pieces = await Promise.all(files.map(each => readTranscriptPieceBlock(each, 0, 'claude', 100)))
    for (const [n, piece] of pieces.entries()) {
      const rest = piece.next === null ? '' : (await readTranscriptPieceBlock(files[n], piece.next, 'claude')).text
      expect(piece.text + rest).toBe(`${lineOf(n)}\n${said}\n`)
    }
  })
})
