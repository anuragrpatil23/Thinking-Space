import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { readTranscriptPieceBlock } from '../electron/src/lego_blocks/transcriptPieceBlock'
import { followTranscriptBlock, loadAndParseNativeAiSession } from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import { parseNativeAiSession, startNativeAiSessionParseBlock } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'

// A transcript read a piece at a time must give exactly what a whole read gives: the same text, and the same parse.

let dir = ''
beforeEach(async () => { dir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'piece-')) })
afterEach(async () => { await fsPromises.rm(dir, { recursive: true, force: true }) })

const line = (at: number, role: 'user' | 'assistant', text: string) => JSON.stringify({
  type: role, timestamp: new Date(Date.UTC(2026, 11, 18, 9, 0, at)).toISOString(), sessionId: 's-1', cwd: '/tmp/work', requestId: role === 'assistant' ? `r-${at}` : undefined,
  message: role === 'user' ? { role, content: text } : { role, model: 'claude-x', content: [{ type: 'text', text }], usage: { input_tokens: at, output_tokens: 2 * at } },
})

async function readAll(file: string, pieceBytes: number) {
  const pieces: string[] = []
  let offset: number | null = 0
  while (offset !== null) {
    const piece = await readTranscriptPieceBlock(file, offset, 'claude', pieceBytes)
    pieces.push(piece.text)
    offset = piece.next
  }
  return pieces
}

describe('reading a transcript a piece at a time', () => {
  it('cuts only at line ends, keeps characters whole, and joins back to the file but for a line still being written', async () => {
    // Long lines and characters of two to four bytes, so pieces of a few bytes land inside both.
    // Few of them: at one byte a piece, every byte is a read of its own.
    const lines = Array.from({ length: 8 }, (_, at) => line(at, at % 2 ? 'assistant' : 'user', `naïve 東京 🙂 ${'x'.repeat(at * 35)}`))
    const whole = `${lines.join('\n')}\n`
    const text = `${whole}{"type":"user","partial":tr`
    const file = path.join(dir, 's.jsonl')
    await fsPromises.writeFile(file, text, 'utf-8')
    for (const size of [1, 5, 64, 1000, 1 << 20]) {
      const pieces = await readAll(file, size)
      expect(pieces.join('')).toBe(whole)
      for (const piece of pieces.slice(0, -1)) expect(piece.endsWith('\n')).toBe(true)
    }
  })

  it('gives the same parse as the whole text', async () => {
    const text = Array.from({ length: 60 }, (_, at) => line(at * 20, at % 2 ? 'assistant' : 'user', `turn ${at} — ünïcode`)).join('\n')
    const file = path.join(dir, 't.jsonl')
    await fsPromises.writeFile(file, text, 'utf-8')
    const env = { source: 'claude' as const, relPath: 'p/t.jsonl', mtime: 1 }
    const whole = parseNativeAiSession({ ...env, text })
    expect(whole.length).toBeGreaterThan(0)
    const parse = startNativeAiSessionParseBlock(env)
    for (const piece of await readAll(file, 97)) for (const raw of piece.split('\n')) parse.line(raw)
    expect(JSON.stringify(parse.finish())).toBe(JSON.stringify(whole))
  })

  it('refuses an offset that is not a whole number of bytes', async () => {
    const file = path.join(dir, 'u.jsonl')
    await fsPromises.writeFile(file, 'a\n', 'utf-8')
    await expect(readTranscriptPieceBlock(file, -1, 'claude')).rejects.toThrow()
    await expect(readTranscriptPieceBlock(file, 0.5, 'claude')).rejects.toThrow()
    expect(await readTranscriptPieceBlock(file, 2, 'claude')).toEqual({ text: '', next: null, end: 2, isCut: false })
  })
})

describe('a load of the sessions', () => {
  it('reads on in one written to lately, and holds nothing of one quiet for more than 20 minutes', async () => {
    const file = path.join(dir, 'quiet.jsonl')
    await fsPromises.writeFile(file, `${line(1, 'user', 'one')}\n${line(2, 'assistant', 'two')}\n`, 'utf-8')
    const asked: number[] = []
    vi.stubGlobal('window', { electronAPI: { nativeAiSessionsList: () => undefined, nativeAiSessionRead: () => undefined, nativeAiSessionReadPiece: async (_: string, __: string, offset: number) => { asked.push(offset); return readTranscriptPieceBlock(file, offset, 'claude') } } })
    const load = async (minutesAgo: number) => {
      asked.length = 0
      return loadAndParseNativeAiSession({ source: 'claude', relPath: 'quiet.jsonl', mtime: Date.now() / 1000 - minutesAgo * 60, size: (await fsPromises.stat(file)).size })
    }
    const first = await load(1)
    expect(asked[0]).toBe(0)
    await load(0)
    expect(asked, 'read on, not again').not.toContain(0)
    const quiet = await load(21)
    expect(asked[0], 'let go').toBe(0)
    expect(quiet.map(({ mtime: _, ...row }) => row)).toEqual(first.map(({ mtime: _, ...row }) => row))
    vi.unstubAllGlobals()
  })
})

describe('following a transcript that grows', () => {
  let bytes = 0
  beforeEach(() => {
    bytes = 0
    vi.stubGlobal('window', { electronAPI: {
      nativeAiSessionsList: () => undefined,
      nativeAiSessionRead: () => undefined,
      nativeAiSessionReadPiece: async (_source: string, relPath: string, offset: number) => {
        const piece = await readTranscriptPieceBlock(path.join(dir, relPath), offset, 'claude', 97)
        bytes += piece.end - offset
        return piece
      },
    } })
  })
  afterEach(() => { vi.unstubAllGlobals() })
  const entryOf = async (file: string, mtime: number) => ({ source: 'claude' as const, relPath: path.basename(file), mtime, size: (await fsPromises.stat(file)).size })
  const whole = async (file: string, mtime: number) => JSON.stringify(parseNativeAiSession({ source: 'claude', relPath: path.basename(file), mtime, text: await fsPromises.readFile(file, 'utf-8') }))

  it('gives after every step what a whole read gives, and reads only what is new', async () => {
    const file = path.join(dir, 'g.jsonl')
    // The first turn is a launcher's and later ones a person's: an answer given early must not change a later one.
    const turns = Array.from({ length: 40 }, (_, at) => line(at * 400, at % 3 ? 'assistant' : 'user', at === 0 ? '[spawned-by: garden via start.sh] go' : `turn ${at} — 東京`))
    await fsPromises.writeFile(file, '')
    const follower = followTranscriptBlock('claude', 'g.jsonl', 0)!
    for (const [at, turn] of turns.entries()) {
      // Half a line, as it can be caught while it is written, then the rest of it.
      await fsPromises.appendFile(file, turn.slice(0, 30))
      await follower.read(await entryOf(file, at))
      await fsPromises.appendFile(file, `${turn.slice(30)}\n`)
      expect(JSON.stringify(await follower.read(await entryOf(file, at)))).toBe(await whole(file, at))
    }
    const { size } = await fsPromises.stat(file)
    expect(bytes).toBeLessThan(size + turns.length * 31)
  })

  it('leaves out what is older than its window', async () => {
    const file = path.join(dir, 'w.jsonl')
    const old = line(0, 'user', 'long ago')
    const recent = [line(3000, 'user', 'today'), line(3010, 'assistant', 'yes')].join('\n')
    await fsPromises.writeFile(file, `${old}\n${recent}\n`)
    const since = Date.UTC(2026, 11, 18, 9, 0, 2000)
    const sessions = await followTranscriptBlock('claude', 'w.jsonl', since)!.read(await entryOf(file, 1))
    expect(JSON.stringify(sessions)).toBe(JSON.stringify(parseNativeAiSession({ source: 'claude', relPath: 'w.jsonl', mtime: 1, text: recent })))
  })

  it('finds the time of a line also behind a long message', async () => {
    const file = path.join(dir, 'm.jsonl')
    const { timestamp, ...rest } = JSON.parse(line(3000, 'user', 'a long word '.repeat(600)))
    await fsPromises.writeFile(file, `${line(0, 'user', 'long ago')}\n${JSON.stringify({ ...rest, timestamp })}\n${line(3010, 'assistant', 'yes')}\n`)
    const sessions = await followTranscriptBlock('claude', 'm.jsonl', Date.UTC(2026, 11, 18, 9, 0, 2000))!.read(await entryOf(file, 1))
    expect(sessions.map(({ startedIso, userMsgCount }) => [startedIso, userMsgCount])).toEqual([[timestamp, 1]])
  })

  it('takes a last line that has no line end, once, and goes on after it', async () => {
    const file = path.join(dir, 'e.jsonl')
    await fsPromises.writeFile(file, `${line(0, 'user', 'hello')}\n${line(20, 'assistant', 'yes')}`)
    const follower = followTranscriptBlock('claude', 'e.jsonl', null)!
    // Asked twice at once, as two parts of the app can.
    const [first, second] = await Promise.all([follower.read(await entryOf(file, 1)), follower.read(await entryOf(file, 1))])
    expect(JSON.stringify(first)).toBe(await whole(file, 1))
    expect(JSON.stringify(second)).toBe(await whole(file, 1))
    await fsPromises.appendFile(file, `\n${line(40, 'user', 'more')}\n`)
    expect(JSON.stringify(await follower.read(await entryOf(file, 2)))).toBe(await whole(file, 2))
  })

  it('serves the AI activity too: a busy transcript is read whole once, then only what is new', async () => {
    const file = path.join(dir, 'l.jsonl')
    await fsPromises.writeFile(file, Array.from({ length: 50 }, (_, at) => `${line(at * 20, at % 2 ? 'assistant' : 'user', `turn ${at}`)}\n`).join(''))
    const now = Math.floor(Date.now() / 1000)
    expect(JSON.stringify(await loadAndParseNativeAiSession(await entryOf(file, now)))).toBe(await whole(file, now))
    bytes = 0
    const added = `${line(1100, 'user', 'one more')}\n`
    await fsPromises.appendFile(file, added)
    expect(JSON.stringify(await loadAndParseNativeAiSession(await entryOf(file, now)))).toBe(await whole(file, now))
    expect(bytes).toBe(Buffer.byteLength(added))
  })

  it('starts over when the file became shorter or is another one now', async () => {
    const file = path.join(dir, 'n.jsonl')
    const write = (count: number, word: string) => fsPromises.writeFile(file, Array.from({ length: count }, (_, at) => `${line(at * 20, 'user', word)}\n`).join(''))
    await write(5, 'first')
    const follower = followTranscriptBlock('claude', 'n.jsonl', 0)!
    await follower.read(await entryOf(file, 1))
    await write(2, 'shorter')
    expect(JSON.stringify(await follower.read(await entryOf(file, 2)))).toBe(await whole(file, 2))
    await write(9, 'longer than before')
    expect(JSON.stringify(await follower.read(await entryOf(file, 3)))).toBe(await whole(file, 3))
  })
})
