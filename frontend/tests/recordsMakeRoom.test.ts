import { expect, it } from 'vitest'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readOnceBlock } from '@/services/lego_blocks/integrations/readOnceBlock'

it('on the phone, records iCloud has yet to bring leave the places free for the note that is opened', async () => {
  const opened: string[] = []
  let onTheWay = 0
  let most = 0
  const bring: Array<() => void> = []
  const fs = {
    listFileStats: async () => Array.from({ length: 300 }, (_, n) => ({ name: `${n}.md`, mtimeMs: 1, size: 1 })),
    read: async (path: string) => { opened.push(path); return path },
    readAside: (path: string) => {
      most = Math.max(most, ++onTheWay)
      return new Promise<string>(resolve => { bring.push(() => { onTheWay--; resolve(path) }) })
    },
  } as unknown as VaultFS
  const all = readOnceBlock(text => text).folder(fs, 'ai-activity/digests', '.md')
  let done = false
  void all.then(() => { done = true })
  while (!done) { bring.splice(0).forEach(go => go()); await new Promise(resolve => setTimeout(resolve, 0)) }
  expect((await all).values).toHaveLength(300)
  expect(opened).toEqual([])
  expect(most).toBe(8)
})
