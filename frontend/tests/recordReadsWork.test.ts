import { beforeEach, expect, it, vi } from 'vitest'
import { appendProposalsBlock, appendVerdictsBlock, readAllVerdictsBlock } from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import { deleteUndertakingBlock, listSectionRecordsBlock, listUndertakingFilesBlock, readUndertakingFilesBlock, writeSectionBlock, writeUndertakingBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import type { UndertakingRecord } from '@/services/lego_blocks/units/aiActivityUndertakingBlock'
import type { AssignmentVerdictBlock } from '@/services/lego_blocks/units/assignmentVerdictBlock'
import { fileClaimsOrch } from '@/services/orchestrators/sessionFilingOrch'

// Counts the files read, not the time. So Far looks for new work each time it is come back to,
// in every project; each look read the whole log of what was decided once per project (70 MB
// in a vault with 69 projects), and every line's file, although nothing had changed.

const files = new Map<string, { text: string; mtimeMs: number }>()
const within = (dir: string) => [...files.keys()].filter(path => path.startsWith(`${dir}/`)).map(path => path.slice(dir.length + 1)).filter(name => !name.includes('/'))
const reads: string[] = []
const fs = {
  // Only what is there counts: asking for a log that a project does not have reads nothing, and makes certain it is not there.
  read: async (path: string) => { const file = files.get(path); if (!file) throw new Error(`No such file: ${path}`); reads.push(path); return file.text },
  // The same time after its own writing, as for two writes within one tick.
  write: async (path: string, text: string) => { files.set(path, { text, mtimeMs: files.get(path)?.mtimeMs ?? 1 }) },
  delete: async (path: string) => { files.delete(path) },
  exists: async (path: string) => files.has(path),
  stat: async (path: string) => { const { text, mtimeMs } = files.get(path)!; return { mtime: mtimeMs / 1000, ctime: 0, size: text.length } },
  mkdir: async () => undefined,
  list: async (dir: string) => ({ files: within(dir), folders: [] }),
  listFileStats: async (dir: string) => within(dir).map(name => { const { text, mtimeMs } = files.get(`${dir}/${name}`)!; return { name, mtimeMs, size: text.length } }),
}
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => fs }))

const PROJECTS = ['P', 'Q', 'R']
const LOG = 'ai-activity/assignment-log/2026-12.jsonl'
const line = (key: string, head = ''): UndertakingRecord => ({ uuid: key, key, title: key, projectId: 'p', section: '', createdAt: '2026-12-01', updatedAt: '2026-12-01', sortOrder: 1, tags: [], proposedTags: [], grewOutOf: [], fedBy: [], produced: [], chains: [], files: [], origin: 'by-hand', bucket: false, head, comments: [] })
const verdict = (projectId: string): AssignmentVerdictBlock => ({ sessionId: 's1', projectId, proposed: null, confidence: 0, verdict: 'modify', correctedTo: { kind: 'existing', key: 'a' }, decidedBy: 'queue', proposedBy: '', at: '2026-12-10T10:00:00.000Z' })
const lookEverywhere = async () => { for (const project of PROJECTS) await fileClaimsOrch(project) }

beforeEach(async () => {
  files.clear()
  for (const project of PROJECTS) {
    await writeUndertakingBlock(project, line('a'))
    await writeSectionBlock(project, { uuid: 's', key: 's', title: 'S', projectId: 'p', sortOrder: 1, body: '' } as unknown as Parameters<typeof writeSectionBlock>[1])
    await appendProposalsBlock(project, [])
  }
  await appendVerdictsBlock(PROJECTS.map(verdict))
  reads.length = 0
})

it('reads the log of what was decided once for all projects, and nothing at a look after which nothing changed', async () => {
  await lookEverywhere()
  expect(reads.filter(path => path === LOG)).toHaveLength(1)
  expect(reads.filter(path => path.includes('/undertakings/'))).toHaveLength(PROJECTS.length)
  reads.length = 0
  await lookEverywhere()
  for (const project of PROJECTS) await listUndertakingFilesBlock(project)
  expect(reads).toEqual([])
})

it('knows at once what was written or taken away here, though the file has the same time', async () => {
  const heads = async () => (await listUndertakingFilesBlock('P')).map(({ head }) => head)
  await writeUndertakingBlock('P', line('a', 'One.'))
  expect(await heads()).toEqual(['One.'])
  await writeUndertakingBlock('P', line('a', 'Two.'))
  expect(await heads()).toEqual(['Two.'])
  await deleteUndertakingBlock('P', 'a')
  expect(await heads()).toEqual([])
  expect((await readAllVerdictsBlock()).verdicts).toHaveLength(3)
  await appendVerdictsBlock([verdict('P')])
  expect((await readAllVerdictsBlock()).verdicts).toHaveLength(4)
})

it('reads again only the one file another device or an agent changed', async () => {
  await lookEverywhere()
  for (const project of PROJECTS) await listSectionRecordsBlock(project)
  const path = 'ai-activity/thinking-organizer/Q/undertakings/a.md'
  files.set(path, { text: files.get(path)!.text.replace('title: a', 'title: b'), mtimeMs: 2 })
  reads.length = 0
  expect((await listUndertakingFilesBlock('Q'))[0].title).toBe('b')
  await lookEverywhere()
  for (const project of PROJECTS) await listSectionRecordsBlock(project)
  expect(reads).toEqual([path])
})

it('has at most 24 reads waiting on the disk, however many folders are opened together, and a failed one holds up none', async () => {
  const projects = Array.from({ length: 40 }, (_, at) => `N${at}`)
  for (const project of projects) for (const key of ['a', 'b', 'c']) files.set(`ai-activity/thinking-organizer/${project}/undertakings/${key}.md`, { text: files.get('ai-activity/thinking-organizer/P/undertakings/a.md')!.text, mtimeMs: 1 })
  let now = 0
  let most = 0
  const read = vi.spyOn(fs, 'read').mockImplementation(async (path) => {
    most = Math.max(most, ++now)
    await new Promise(resolve => setTimeout(resolve, 0))
    now -= 1
    if (path.endsWith('/c.md')) throw new Error('Not downloaded')
    return files.get(path)!.text
  })
  const lines = await Promise.all(projects.map(listUndertakingFilesBlock))
  read.mockRestore()
  expect([most, now, lines.flat().length]).toEqual([24, 0, 80])
  // The ones that failed are not kept as missing.
  expect((await Promise.all(projects.map(listUndertakingFilesBlock))).flat()).toHaveLength(120)
})

it('gives up on a file that never answers, and on the rest at once when none does', async () => {
  vi.useFakeTimers()
  const [never, project] = [new Promise<string>(() => undefined), 'ai-activity/thinking-organizer/S/undertakings']
  const text = files.get('ai-activity/thinking-organizer/P/undertakings/a.md')!.text
  for (let at = 0; at < 100; at += 1) files.set(`${project}/${at}.md`, { text, mtimeMs: 1 })
  const read = vi.spyOn(fs, 'read').mockImplementation(async path => (path.endsWith('/7.md') ? never : text))
  const one = readUndertakingFilesBlock('S')
  await vi.advanceTimersByTimeAsync(0)
  await vi.advanceTimersByTimeAsync(15_000)
  expect((await one).unread.map(({ path }) => path)).toEqual([`${project}/7.md`])
  for (let at = 0; at < 100; at += 1) files.set(`${project}/${at}.md`, { text, mtimeMs: 2 })
  read.mockImplementation(() => never)
  const none = readUndertakingFilesBlock('S')
  await vi.advanceTimersByTimeAsync(0)
  await vi.advanceTimersByTimeAsync(30_000)
  expect((await none).unread).toHaveLength(100)
  read.mockImplementation(async () => text)
  expect((await readUndertakingFilesBlock('S')).values).toHaveLength(100)
  read.mockRestore()
  vi.useRealTimers()
})
