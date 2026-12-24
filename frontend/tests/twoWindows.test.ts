// @vitest-environment jsdom
// Two windows of the app change one file at the same moment: both changes are in it after. docs/contracts/DURABILITY.md.
//
// A new store is one line in `stores`: each adds something named by `word`.

import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@/services/orchestrators/aiActivityUndertakingOrch'
import '@/services/orchestrators/aiAssistPromptHistoryOrch'
import '@/services/orchestrators/dailyInsightsOrch'
import '@/services/orchestrators/feedNotesOrch'
import '@/services/orchestrators/readingMarksOrch'
import '@/services/orchestrators/rssFeedOrch'
import '@/services/orchestrators/userProfileOrch'
import '@/services/orchestrators/vaultUiPreferencesOrch'
import '@/services/orchestrators/webSiteOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/services/orchestrators/feedFolderOrch', () => ({ feedFolderOrch: async () => 'feed' }))
vi.mock('@/services/lego_blocks/units/vaultWritePrefsBlock', async original => ({
  ...await original<object>(), getVaultWriteAiActivityAnyEnabled: async () => true, getVaultWriteAiActivityEnabled: async () => true,
}))

const AT = Date.parse('2026-01-05T12:00:00Z')
const LINE = 'ai-activity/thinking-organizer/Garden/undertakings/beds.md'

/** One window: its own copy of every module, as a second renderer has. */
async function openWindow(fs: ReturnType<typeof createMemoryVaultFsBlock>['fs']) {
  vi.resetModules()
  const { setVaultFSInstance } = await import('@/services/lego_blocks/integrations/fsBlock')
  setVaultFSInstance(fs)
  const [projects, canvas, binding, manual, spans, pace, review, log, undertakings, prompts, insights, notes, marks, feeds, profile, ui, sites, infra] = await Promise.all([
    import('@/services/lego_blocks/integrations/projectsStorageBlock'),
    import('@/services/lego_blocks/integrations/canvasStorageBlock'),
    import('@/services/lego_blocks/integrations/canvasProjectBindingBlock'),
    import('@/services/lego_blocks/integrations/manualSessionBlock'),
    import('@/services/lego_blocks/integrations/thinkingspaceReadingBlock'),
    import('@/services/lego_blocks/integrations/readingPaceStoreBlock'),
    import('@/services/lego_blocks/integrations/readingReviewStoreBlock'),
    import('@/services/lego_blocks/integrations/assignmentLogStoreBlock'),
    import('@/services/orchestrators/aiActivityUndertakingOrch'),
    import('@/services/orchestrators/aiAssistPromptHistoryOrch'),
    import('@/services/orchestrators/dailyInsightsOrch'),
    import('@/services/orchestrators/feedNotesOrch'),
    import('@/services/orchestrators/readingMarksOrch'),
    import('@/services/orchestrators/rssFeedOrch'),
    import('@/services/orchestrators/userProfileOrch'),
    import('@/services/orchestrators/vaultUiPreferencesOrch'),
    import('@/services/orchestrators/webSiteOrch'),
    import('@/services/lego_blocks/integrations/aiSynthesisInfraBlock'),
  ])
  const board = canvas.createCanvasStorageAdapter({ path: '.thinking-space/board.json', dir: '.thinking-space', version: 1 })
  const session = marks.openReadingMarksOrch({ id: 'book', path: 'a.pdf', title: 'A' } as never)
  const isOne = (word: string) => word === 'note-one'
  const stores: Record<string, (word: string) => Promise<unknown>> = {
    projects: word => projects.addProjectBlock({ name: word }),
    'a board': word => board.write([{ id: word, type: 'post-it', text: word, updatedAt: AT } as never]),
    'boards bound to a project': word => binding.setCanvasProjectBindingBlock(word, 'p'),
    'sessions entered by hand': word => manual.appendManualSession(fs, { key: word, project: 'p', topic: 't', startMs: AT, endMs: AT + 1000, recordedAt: AT } as never),
    'reading time': word => spans.appendReadingSpan(fs, { key: word, filePath: 'a.md', startMs: AT, endMs: AT + 60_000, activeMs: 60_000 } as never),
    'reading pace': word => pace.appendReadingPaceBlock({ key: word, startMs: AT } as never),
    'answers in review': word => review.appendReadingReviewEventBlock(fs, 'aaaaaa', { key: `src/${word}`, at: AT, grade: 'keep' } as never),
    highlights: (word) => {
      session.put(word, { kind: 'highlight', quote: word, text: word, crt: AT, upd: AT, del: 0 } as never, { keepUpd: true })
      return session.flush()
    },
    'what sessions said of their work': word => log.appendProposalsBlock('Garden', [{ sessionId: word, projectId: 'Garden', target: { kind: 'existing', key: 'k' }, confidence: 1, rationale: word, proposedBy: 'threads', proposedAt: new Date(AT).toISOString() } as never]),
    'a line of So Far': word => (isOne(word) ? undertakings.updateUndertakingHeadOrch('Garden', 'beds', word) : undertakings.addUndertakingCommentOrch('Garden', 'beds', word)),
    'prompts for the AI': word => prompts.recordAiAssistPromptHistoryOrch(word),
    'insights of the day': word => insights.logDailyInsight({ date: '2026-01-05', insights: [word] }, fs).catch(() => undefined),
    'notes on articles': word => notes.addFeedNoteOrch({ kind: 'comment', text: word, feedTitle: 'Example', item: { id: 'f::1', title: 'Story', link: 'https://example.com' } as never }),
    'feeds and groups': word => feeds.addRssFeedGroupOrch(word),
    profile: word => profile.updateUserProfileOrch(isOne(word) ? { name: word } : { memories: [word] }),
    settings: word => (isOne(word) ? ui.setFileActivityIgnoredPathsOrch([word]) : ui.setFoldersNotIndexedOrch([word])),
    'web sites': word => sites.addWebSiteOrch(word, 'https://example.com', null),
    'the fields of a note': word => infra.patchNoteFrontmatterBlock(fs, { path: 'note.md', set: { [word]: word } }),
  }
  return stores
}

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const all = () => [...vault.files.values()].join('\n')

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('ltm-vault-root', '/vault')
  vault = createMemoryVaultFsBlock({
    'note.md': '---\ntitle: A\n---\nBody\n',
    [LINE]: '---\nuuid: u\nkey: beds\ntitle: Beds\nrecord_kind: undertaking\nproject_id: p\nparent: s\ncreated_at: 2026-01-01\nupdated_at: 2026-01-01\nsort_order: 1\n---\n',
  })
  // A disk takes a moment, so both windows have read before either writes.
  const { read, write } = vault.fs
  const moment = () => new Promise(resolve => setTimeout(resolve, 2))
  vault.fs.read = async (path) => { await moment(); return read(path) }
  vault.fs.write = async (path, text, over) => { await moment(); return write(path, text, over) }
  // The lock every window of a profile sees.
  const turns = new Map<string, Promise<unknown>>()
  vi.stubGlobal('navigator', { locks: { request: (name: string, work: () => Promise<unknown>) => {
    const mine = (turns.get(name) ?? Promise.resolve()).then(work, work)
    turns.set(name, mine.catch(() => undefined))
    return mine
  } } })
})

describe('two windows at once', async () => {
  const names = Object.keys((await openWindow(createMemoryVaultFsBlock().fs)))
  it.each(names)('%s: both changes are kept', async (name) => {
    const one = await openWindow(vault.fs), two = await openWindow(vault.fs)
    await Promise.all([one[name]('note-one'), two[name]('note-two')])
    expect(all()).toContain('note-one')
    expect(all()).toContain('note-two')
  })
})
