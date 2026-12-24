// @vitest-environment node
// A file of choices written whole again (docs/contracts/DURABILITY.md). What must never happen:
// what this version does not know goes, or a file it cannot make out is written over. That a cut
// or a failed read leaves the old file is in writersCutOff.test.ts, for the stores built on this.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { NodeVaultFS } from '../scripts/agent/nodeVaultFs'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { keptFileBlock } from '@/services/lego_blocks/integrations/keptFileBlock'

interface Choices { size: number; shelves: { id: string; name: string }[] }
const read = (raw: unknown): Choices => {
  const from = (raw ?? {}) as Partial<Choices>
  return { size: from.size ?? 1, shelves: (from.shelves ?? []).filter(shelf => shelf.name).map(({ id, name }) => ({ id, name })) }
}
const PATH = 'settings/of/shelves.json'
const file = keptFileBlock(PATH, read)
let vault: string
const onDisk = () => readFileSync(join(vault, PATH), 'utf-8')
const put = (text: string) => { mkdirSync(join(vault, 'settings/of'), { recursive: true }); writeFileSync(join(vault, PATH), text) }

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'keeping-unknown-'))
  resetVaultFSInstance()
  setVaultFSInstance(new NodeVaultFS(vault))
})
afterEach(() => {
  resetVaultFSInstance()
  rmSync(vault, { recursive: true, force: true })
})

it('is null when there is no file, and makes it with its folders on the first save', async () => {
  expect(await file.load()).toBeNull()
  await file.change(() => ({ size: 2, shelves: [] }))
  expect(await file.load()).toEqual({ size: 2, shelves: [] })
})

it('keeps fields and records it does not know, and takes out what was removed', async () => {
  put(JSON.stringify({ size: 1, colour: 'red', shelves: [{ id: 'a', name: 'A', lamp: true }, { id: 'b', name: 'B' }, { id: 'c', drawer: 4 }] }))
  await file.change(now => ({ size: 3, shelves: now!.shelves.filter(shelf => shelf.id !== 'b').map(shelf => ({ ...shelf, name: 'Z' })) }))
  expect(JSON.parse(onDisk())).toEqual({ size: 3, colour: 'red', shelves: [{ id: 'a', name: 'Z', lamp: true }, { id: 'c', drawer: 4 }] })
})

it('writes nothing over a file that is damaged or holds something else', async () => {
  for (const text of ['{"size":1,"shelves":[{"id":"a"', '{"size":1,"shelves":{"a":"A"}}']) {
    put(text)
    await expect(file.change(() => ({ size: 2, shelves: [{ id: 'n', name: 'N' }] }))).rejects.toThrow()
    expect(onDisk()).toBe(text)
  }
})

it('lifts an earlier form of the file before it changes it', async () => {
  put('[{"id":"a","name":"A","lamp":true}]')
  await keptFileBlock(PATH, read, raw => (Array.isArray(raw) ? { shelves: raw } : raw)).change(now => ({ ...now!, size: 2 }))
  expect(JSON.parse(onDisk())).toEqual({ size: 2, shelves: [{ id: 'a', name: 'A', lamp: true }] })
})

it.each([['', 'a\n'], [' of a file that was not there yet', null]])('what another program wrote meanwhile is read, and the change%s made to that', async (_, first) => {
  if (first) put(first)
  let isFirst = true
  await changeFileBlock(PATH, (now) => {
    if (isFirst) put('a\nb\n')
    isFirst = false
    return `${now ?? ''}c\n`
  })
  expect(onDisk()).toBe('a\nb\nc\n')
})
