import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { expect, it } from 'vitest'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readOnceBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import { parseVaultSessionsBlock, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

// The rows of parsed transcripts and the records in the vault stay for as long as the app runs, so nothing in them may hold on to the text they came from.

setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc') as () => void
const heldMb = () => { collect(); return process.memoryUsage().heapUsed / 1e6 }

const id = (n: number) => `${String(10_000_000 + n)}-0000-4000-8000-000000000000`
const talk = (n: number) => `the tide turns over the grey stones → ${n}\n`.repeat(12_000)
const mirrored = (n: number) => ({ path: `ai-activity/raw-sessions/claude-code/2026-05-12_${id(n).slice(0, 8)}.md`, mtime: 1, text: `# Claude Code Session — ${id(n)}\n_Last saved: 2026-05-12T14-59-21_\n\nPrimary working directory: /made/up/garden\n\n---\n## User\nWater the beans by the wall and tell me how it went\n\n${talk(n)}` })
const exported = (n: number) => ({ path: `ai-activity/raw-sessions/chatgpt/talk-${n}.md`, mtime: 1, text: `---\nprovider: chatgpt\nconversation_id: ${id(n)}\ncreated: 2026-05-12 10:00\ntitle: A long talk about the beans by the wall\n---\n## User\n*2026-05-12 10:00*\n${talk(n)}` })

it.each([['a mirrored transcript', mirrored], ['a chat export', exported]])('%s is let go of once it is parsed', (_name, make) => {
  const kept: ParsedSession[] = []
  const before = heldMb()
  for (let n = 0; n < 40; n++) kept.push(...parseVaultSessionsBlock(make(n))) // 40 texts of about 1 MB
  expect(heldMb() - before).toBeLessThan(5)
  expect(kept).toHaveLength(40)
  expect(kept[7].sessionId).toBe(id(7))
  expect(kept[7].topic).toMatch(/beans by the wall/)
})

it('a record that is kept by its reader lets go of its file', async () => {
  const fs = {
    listFileStats: async () => Array.from({ length: 40 }, (_, n) => ({ name: `${n}.md`, mtimeMs: 1, size: 1 })),
    read: async (path: string) => `title: The beans by the wall, ${path}\n${talk(1)}`,
  } as unknown as VaultFS
  const records = readOnceBlock(text => ({ title: text.slice(7, text.indexOf('\n')) }))
  const before = heldMb()
  const first = await records.folder(fs, 'garden', '.md')
  expect(heldMb() - before).toBeLessThan(5)
  expect(first.values[0].title).toBe('The beans by the wall, garden/0.md')
  // Still the very same record at the next look, so that nothing is drawn again
  expect((await records.folder(fs, 'garden', '.md')).values[0]).toBe(first.values[0])
})
