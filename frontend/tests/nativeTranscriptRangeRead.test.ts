import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }))

import { readTranscriptBetweenBlock, readTranscriptSinceBlock } from '../electron/src/lego_blocks/nativeAiSessionsBlock'

// A transcript of 40 000 lines, one a minute from a fixed start, each padded so the file spans many 1 MB chunks.
const START = Date.parse('2026-12-01T00:00:00Z')
const at = (minute: number) => new Date(START + minute * 60_000).toISOString()
let dir = ''
let file = ''

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'transcript-'))
  file = path.join(dir, 's.jsonl')
  const pad = 'x'.repeat(200)
  const lines: string[] = []
  for (let minute = 0; minute < 40_000; minute += 1) {
    lines.push(JSON.stringify({ type: 'user', timestamp: at(minute), n: minute, pad }))
    if (minute % 1000 === 0) lines.push(JSON.stringify({ type: 'summary', n: `no-time-${minute}` }))
  }
  await writeFile(file, `${lines.join('\n')}\n`)
})
afterAll(async () => { await rm(dir, { recursive: true, force: true }) })

const minutes = (text: string) => text.split('\n').filter(Boolean).map(line => JSON.parse(line).n).filter((n: unknown) => typeof n === 'number')

describe('reading a transcript by time, never whole', () => {
  it('reads one sitting: exactly the lines between its start and end', async () => {
    const got = minutes(await readTranscriptBetweenBlock(file, Date.parse(at(20_000)), Date.parse(at(20_090))))
    expect(got[0]).toBe(20_000)
    expect(got[got.length - 1]).toBe(20_090)
    expect(got).toHaveLength(91)
  })

  it('reads a sitting at the very start and at the very end of the file', async () => {
    expect(minutes(await readTranscriptBetweenBlock(file, Date.parse(at(0)), Date.parse(at(5))))).toEqual([0, 1, 2, 3, 4, 5])
    const tail = minutes(await readTranscriptBetweenBlock(file, Date.parse(at(39_995)), Date.parse(at(50_000))))
    expect(tail).toEqual([39_995, 39_996, 39_997, 39_998, 39_999])
  })

  it('finds a sitting past long stretches with no time in them, such as pasted pictures', async () => {
    // Each picture is far longer than what is first looked at for a time, and says its own time only at its end.
    const picture = (minute: number) => JSON.stringify({ type: 'user', picture: 'x'.repeat(3 * 1024 * 1024), timestamp: at(minute) })
    const heavy = path.join(dir, 'pictures.jsonl')
    const lines = Array.from({ length: 30 }, (_, n) => [JSON.stringify({ type: 'user', timestamp: at(n * 10), n: n * 10 }), picture(n * 10 + 1)]).flat()
    await writeFile(heavy, `${lines.join('\n')}\n`)
    expect(minutes(await readTranscriptBetweenBlock(heavy, Date.parse(at(270)), Date.parse(at(280))))).toEqual([270, 280])
  })

  it('hands over the talk and not the pictures: their bytes, and the long texts of records nobody reads, stay out', async () => {
    const bytes = 'iVBORw0KGgo'.repeat(20_000)
    const words = 'What was said — in 東京 → whole. '.repeat(2000)
    const lines = [
      { type: 'api-request-blob', cwd: '/made/up', timestamp: at(0), body: words },
      { type: 'user', timestamp: at(1), message: { content: [{ type: 'tool_result', content: [{ type: 'image', source: { data: bytes } }] }] }, toolUseResult: { file: { base64: bytes } } },
      { type: 'user', timestamp: at(2), message: { content: words } },
      { type: 'assistant', timestamp: at(3), message: { content: [{ type: 'tool_use', input: { data: words } }] } },
      { type: 'user', timestamp: at(4), message: { content: [{ type: 'tool_result', content: words }] } },
    ]
    const talk = path.join(dir, 'talk.jsonl')
    await writeFile(talk, `${lines.map(line => JSON.stringify(line)).join('\n')}\n`)
    const got = (await readTranscriptBetweenBlock(talk, Date.parse(at(0)), Date.parse(at(9)))).split('\n').map(line => JSON.parse(line))
    expect(got[0]).toEqual({ ...lines[0], body: '' })
    expect(got[1]).toEqual({ type: 'user', timestamp: at(1), message: { content: [{ type: 'tool_result', content: [{ type: 'image', source: { data: '' } }] }] }, toolUseResult: { file: { base64: '' } } })
    expect(got.slice(2)).toEqual(lines.slice(2))
  })

  it('leaves out only the pictures of a Codex transcript', async () => {
    const line = (url: string) => ({ type: 'response_item', timestamp: at(1), payload: { type: 'message', content: [{ type: 'input_text', text: 'said '.repeat(1000) }, { type: 'input_image', image_url: url }] } })
    const codex = path.join(dir, 'codex.jsonl')
    await writeFile(codex, JSON.stringify(line(`data:image/png;base64,${'iVBORw0KGgo'.repeat(1000)}`)))
    expect(JSON.parse(await readTranscriptBetweenBlock(codex, Date.parse(at(0)), Date.parse(at(9)), 'codex'))).toEqual(line(''))
  })

  it('breaks no letter where one read ends and the next begins', async () => {
    const wide = path.join(dir, 'wide.jsonl')
    const lines = Array.from({ length: 12 }, (_, n) => ({ type: 'user', timestamp: at(n), message: { content: `${'x'.repeat(n)}${'東京→'.repeat(50_000)}` } }))
    await writeFile(wide, `${lines.map(line => JSON.stringify(line)).join('\n')}\n`)
    const got = await readTranscriptBetweenBlock(wide, Date.parse(at(0)), Date.parse(at(20)))
    expect(got.split('\n').map(line => JSON.parse(line))).toEqual(lines)
  })

  it('reads only the latest lines from a time on', async () => {
    const got = minutes(await readTranscriptSinceBlock(file, Date.parse(at(39_900))))
    expect(got[0]).toBe(39_900)
    expect(got[got.length - 1]).toBe(39_999)
    expect(got).toHaveLength(100)
  })
})
