import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readJsonToChangeSyncBlock } from '../electron/src/lego_blocks/jsonFileBlock'

// Whoever reads through this writes the file whole a moment later: what it answers decides whether
// everything the file held survives.

let dir = ''
let file = ''
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'json-file-')); file = join(dir, 'profiles.json') })
afterEach(() => { rmSync(dir, { recursive: true, force: true }); vi.restoreAllMocks() })

it('gives what the file holds, and nothing only where there is nothing', () => {
  expect(readJsonToChangeSyncBlock(file)).toBeNull()
  writeFileSync(file, ' \n')
  expect(readJsonToChangeSyncBlock(file)).toBeNull()
  writeFileSync(file, '{"a":1}')
  expect(readJsonToChangeSyncBlock(file)).toEqual({ a: 1 })
})

it('a file that is there and cannot be read is an error, never an empty one', () => {
  writeFileSync(file, '{"a":1}')
  chmodSync(file, 0o000)
  expect(() => readJsonToChangeSyncBlock(file)).toThrow('profiles.json could not be read just now, so nothing was changed.')
  chmodSync(file, 0o600)
  expect(readFileSync(file, 'utf8')).toBe('{"a":1}')
})

it('text that is not JSON is kept whole beside the new file', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  writeFileSync(file, '{"a":1,')
  expect(readJsonToChangeSyncBlock(file)).toBeNull()
  const [aside, ...more] = readdirSync(dir)
  expect(more).toEqual([])
  expect(aside).toMatch(/^profiles\.json\.unreadable-\d+$/)
  expect(readFileSync(join(dir, aside), 'utf8')).toBe('{"a":1,')
})
