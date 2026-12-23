import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as fsPromises from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { readTranscriptPieceBlock } from '../electron/src/lego_blocks/transcriptPieceBlock'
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
    const piece = await readTranscriptPieceBlock(file, offset, pieceBytes)
    pieces.push(piece.text)
    offset = piece.next
  }
  return pieces
}

describe('reading a transcript a piece at a time', () => {
  it('cuts only at line ends, keeps characters whole, and joins back to the file', async () => {
    // Long lines and characters of two to four bytes, so pieces of a few bytes land inside both.
    // Few of them: at one byte a piece, every byte is a read of its own.
    const lines = Array.from({ length: 8 }, (_, at) => line(at, at % 2 ? 'assistant' : 'user', `naïve 東京 🙂 ${'x'.repeat(at * 35)}`))
    const text = `${lines.join('\n')}\n{"type":"user","partial":tr`
    const file = path.join(dir, 's.jsonl')
    await fsPromises.writeFile(file, text, 'utf-8')
    for (const size of [1, 5, 64, 1000, 1 << 20]) {
      const pieces = await readAll(file, size)
      expect(pieces.join('')).toBe(text)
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
    await expect(readTranscriptPieceBlock(file, -1)).rejects.toThrow()
    await expect(readTranscriptPieceBlock(file, 0.5)).rejects.toThrow()
    expect(await readTranscriptPieceBlock(file, 2)).toEqual({ text: '', next: null })
  })
})
