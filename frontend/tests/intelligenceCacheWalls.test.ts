import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const home = vi.hoisted(() => ({ dir: '' }))
vi.mock('os', async original => { const real = await original<typeof os>(); const homedir = () => home.dir; return { ...real, homedir, default: { ...real, homedir } } })
beforeAll(() => { home.dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'ts-cache-')) })
afterAll(() => fs.rmSync(home.dir, { recursive: true, force: true }))

it('a task named like a folder above empties nothing but itself, and two writes at once both end whole', async () => {
  const cache = await import('../electron/src/lego_blocks/intelligenceCacheStoreBlock')
  const settings = path.join(home.dir, '.thinking-space', 'settings.json')
  fs.mkdirSync(path.dirname(settings), { recursive: true })
  fs.writeFileSync(settings, '{}')
  const record = (taskId: string, valueJson: string) => ({ taskId, cacheKey: 'k', providerId: 'p', model: 'm', generatedAt: '', valueJson })
  await Promise.all(Array.from({ length: 20 }, (_, i) => cache.writeIntelligenceCacheBlock(record('kept', String(i).repeat(5000)))))
  expect(cache.intelligenceCacheRootDirBlock().startsWith(home.dir)).toBe(true)
  for (const id of ['..', '.', '...', '../..', '/']) await cache.clearIntelligenceCacheBlock(id)
  expect(fs.existsSync(settings)).toBe(true)
  expect((await cache.readIntelligenceCacheBlock('kept', 'k'))?.valueJson).toMatch(/^(\d+)\1+$/)
  expect(fs.readdirSync(path.join(cache.intelligenceCacheRootDirBlock(), 'kept'))).toEqual(['k.json'])
})
