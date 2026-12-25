import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { expect, it } from 'vitest'

// Each adds its lines one by one, reading and writing anew when another was first: as the app and several `thinkspc` do.
const PROGRAM = `
import { promises as fs } from 'fs'
import { atomicWriteIfUnchangedBlock } from '../electron/src/lego_blocks/atomicWriteBlock'
const [file, who] = process.argv.slice(2)
for (let at = 0; at < 25; at += 1) for (;;) {
  const now = await fs.readFile(file, 'utf-8')
  try { await atomicWriteIfUnchangedBlock(file, now + who + at + '\\n', now); break } catch (error) { if (!/VAULT_FILE_CHANGED|keeps changing/.test(error.message)) throw error }
}`

it('no line is lost when several programs write one file', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'turns-'))
  const program = path.join(folder, 'writer.mjs')
  const file = path.join(folder, 'note.md')
  await build({ stdin: { contents: PROGRAM, resolveDir: __dirname, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: program })
  await fs.writeFile(file, '')
  await Promise.all(['a', 'b', 'c', 'd'].map(who => new Promise<void>((resolve, reject) => {
    execFile(process.execPath, [program, file, who], { env: { ...process.env, HOME: folder } }, error => (error ? reject(error) : resolve()))
  })))
  expect((await fs.readFile(file, 'utf-8')).split('\n').filter(Boolean)).toHaveLength(100)
  expect(await fs.readdir(path.join(folder, '.thinking-space', 'turns'))).toEqual([])
  await fs.rm(folder, { recursive: true })
}, 30_000)
