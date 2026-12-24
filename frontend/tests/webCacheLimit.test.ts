import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ data: '', cleared: [] as string[] }))
const { cleared } = held
// Only what clears saved pages exists here: anything that touched cookies or storage would throw.
const electronMock = vi.hoisted(() => () => {
  const electron = {
    app: { getPath: () => held.data },
    session: { fromPartition: (name: string) => ({ clearCache: async () => { held.cleared.push(`${name} pages`) }, clearCodeCaches: async ({ urls }: { urls: string[] }) => { held.cleared.push(`${name} scripts ${urls.length}`) } }) },
  }
  return { ...electron, default: electron }
})
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)
const sizes = vi.hoisted(() => vi.fn())
vi.mock('../electron/src/lego_blocks/appDiskUseBlock', () => ({ folderSizesBlock: sizes }))
const { limitWebCachesBlock, sitesPastLimitBlock, WEB_CACHE_LIMIT_BYTES_BLOCK: LIMIT } = await import('../electron/src/lego_blocks/webCacheLimitBlock')

beforeEach(() => { held.data = mkdtempSync(join(tmpdir(), 'web-cache-')); cleared.length = 0; sizes.mockReset() })
afterEach(() => rmSync(held.data, { recursive: true, force: true }))
const site = (name: string) => { for (const folder of ['Cache', 'Code Cache', 'IndexedDB']) mkdirSync(join(held.data, 'Partitions', name, folder), { recursive: true }); writeFileSync(join(held.data, 'Partitions', name, 'Cookies'), 'signed in') }

it('clears the saved pages of a site past the limit, and of no other', async () => {
  for (const name of ['ws-large', 'ws-small', 'profile-other']) site(name)
  sizes.mockImplementation(async (folders: string[]) => new Map(folders.map(folder => [folder, folder.includes('small') ? 1000 : LIMIT])))
  await limitWebCachesBlock()
  expect(cleared).toEqual(['persist:ws-large pages', 'persist:ws-large scripts 0'])
  expect(sizes.mock.calls[0][0].every((folder: string) => /(Cache|Code Cache)$/.test(folder)), 'only saved pages count').toBe(true)
})

it('pages and scripts count together; at the limit nothing is cleared', () => {
  const half = LIMIT / 2
  expect(sitesPastLimitBlock(['a'], () => half)).toEqual([])
  expect(sitesPastLimitBlock(['a', 'b'], name => (name === 'a' ? half + 1 : 10))).toEqual(['a'])
})

it('a start goes on when it cannot be counted, or when no site was ever opened', async () => {
  await limitWebCachesBlock()
  site('ws-one')
  sizes.mockRejectedValue(new Error('no'))
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  await expect(limitWebCachesBlock()).resolves.toBeUndefined()
  expect(cleared).toEqual([])
})
