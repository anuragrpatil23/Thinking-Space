// @vitest-environment jsdom
// A file or folder that is there and cannot be read just now (iCloud has not brought it, a slow disk)
// is not "nothing there": what was known stays on screen, or the person is told. docs/contracts/DURABILITY.md.

import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readClaudeUsageLogTextBlock } from '@/services/lego_blocks/integrations/aiUsageLogBlock'
import { loadProjectRegistryBlock } from '@/services/lego_blocks/integrations/projectRegistryLoaderBlock'
import { readProjectsBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { appendManualSession, loadManualSessions } from '@/services/lego_blocks/integrations/manualSessionBlock'
import { addFeedNoteOrch, loadFeedNotesOrch, readFeedNotesOrch } from '@/services/orchestrators/feedNotesOrch'
import { loadPersonalTabNamesOrch, savePersonalTabNameOrch } from '@/services/orchestrators/personalTabNamesOrch'
import { loadReadingLibraryOrch } from '@/services/orchestrators/readingLibraryOrch'
import { personalTabNameBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'

vi.mock('@/services/orchestrators/feedFolderOrch', () => ({ feedFolderOrch: async () => 'feed' }))
vi.mock('@/services/lego_blocks/units/vaultWritePrefsBlock', async original => ({
  ...await original<object>(), getVaultWriteAiActivityAnyEnabled: async () => true, getVaultWriteAiActivityEnabled: async () => true,
}))

const AT = Date.parse('2026-01-05T12:00:00Z')
let vault: ReturnType<typeof createMemoryVaultFsBlock>
/** What cannot be read just now: every path with this in it. */
let away: string | null
beforeEach(() => {
  away = null
  vault = createMemoryVaultFsBlock({ 'reading/highlights/book/aaaaaa.json': '{}' })
  const { read, list } = vault.fs
  const reach = (path: string) => { if (away !== null && path.includes(away)) throw new Error('Operation timed out') }
  vault.fs.read = async (path) => { reach(path); return read(path) }
  vault.fs.list = async (path) => { reach(path); return list(path) }
  setVaultFSInstance(vault.fs)
})

it('notes on articles stay on screen', async () => {
  await addFeedNoteOrch({ kind: 'comment', text: 'Mine', feedTitle: 'Example', item: { id: 'f::1', title: 'Story', link: 'https://example.com' } as never })
  away = 'notes'
  await loadFeedNotesOrch(true)
  expect(readFeedNotesOrch().map(({ text }) => text)).toEqual(['Mine'])
})

it('a tab keeps the name the person gave it', async () => {
  await savePersonalTabNameOrch('garden', { label: 'Beds' } as never)
  away = 'garden.json'
  await loadPersonalTabNamesOrch([{ id: 'garden' }])
  expect(personalTabNameBlock('garden')).toMatchObject({ label: 'Beds' })
})

it('hours entered by hand still count', async () => {
  await appendManualSession(vault.fs, { key: 'one', project: 'p', topic: 't', startMs: AT, endMs: AT + 3_600_000, recordedAt: AT } as never)
  expect(await loadManualSessions(vault.fs)).toHaveLength(1)
  away = 'manual-sessions'
  expect(await loadManualSessions(vault.fs)).toHaveLength(1)
})

it('a month of usage that cannot be read does not make the shares smaller', async () => {
  vault.files.set('ai-activity/raw-sessions/claude/usage/2026-01.jsonl', '{}')
  away = '2026-01'
  await expect(readClaudeUsageLogTextBlock(vault.fs)).rejects.toThrow('timed out')
})

it('the list of highlights says that some could not be read, and "no highlights" only when there are none', async () => {
  away = 'aaaaaa'
  expect(await loadReadingLibraryOrch()).toMatchObject({ total: 0, unread: 1 })
  away = 'reading/highlights'
  await expect(loadReadingLibraryOrch()).rejects.toThrow('timed out')
  vault.files.clear()
  away = null
  expect(await loadReadingLibraryOrch()).toMatchObject({ total: 0, unread: 0 })
})

it('the projects keep their names, colours and other folders', async () => {
  vault.files.set('.thinking-space/projects.json', JSON.stringify({ version: 1, projects: [{ uuid: 'p-1', key: 'garden', name: 'Garden', group: 'work', roots: ['work/garden'], mission: '', description: '', aliases: ['yard'], color: '' }] }))
  expect(await readProjectsBlock()).toHaveLength(1)
  away = 'projects.json'
  await loadProjectRegistryBlock()
  expect(await readProjectsBlock()).toMatchObject([{ key: 'garden', aliases: ['yard'] }])
  away = null
  vault.files.delete('.thinking-space/projects.json')
  expect(await readProjectsBlock()).toEqual([])
})
