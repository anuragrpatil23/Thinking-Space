import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createNote, stringifyNote } from '@/services/lego_blocks/units/yamlNoteBlock'
import { setCapabilityFeatureFlag } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import { deleteDb, getNodeByPath, getVaultAssetIndexRecords } from '@/services/lego_blocks/integrations/dbBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { recordSelfWriteBlock } from '@/services/lego_blocks/units/selfWriteTrackerBlock'
import { startVaultLiveRefresh } from '@/services/orchestrators/vaultLiveRefreshOrch'
import { smartSync } from '@/services/orchestrators/vaultSyncOrch'

vi.mock('@/services/lego_blocks/integrations/vaultGitignoreBlock', () => ({ setManagedVaultGitignorePrefixes: async () => undefined }))

type Vault = ReturnType<typeof createDiskVaultBlock>
type WatchEvent = { kind: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'; path: string }

const ROOT = '/vault'
const DEBOUNCE_MS = 15
let emit: (kind: WatchEvent['kind'], path: string) => void
let emitAbsolute: typeof emit
let focus: () => void
let stop: () => void
let vault: Vault
const onSynced = vi.fn()

beforeEach(async () => {
  resetVaultCacheBlock()
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  onSynced.mockClear()

  let onEvent: (event: WatchEvent) => void = () => undefined
  const windowEvents = new EventTarget()
  vi.stubGlobal('window', {
    setTimeout, clearTimeout,
    addEventListener: windowEvents.addEventListener.bind(windowEvents),
    removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    electronAPI: {
      isElectron: true,
      vaultWatchStart: async () => ({ ok: true }),
      vaultWatchStop: async () => ({ ok: true }),
      onVaultWatchEvent: (handler: typeof onEvent) => { onEvent = handler; return () => { onEvent = () => undefined } },
    },
  })
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  emitAbsolute = (kind, path) => onEvent({ kind, path })
  emit = (kind, path) => emitAbsolute(kind, `${ROOT}/${path}`)
  focus = () => { windowEvents.dispatchEvent(new Event('focus')) }

  vault = createDiskVaultBlock({
    'notes/a.md': noteText({ uuid: 'a', title: 'A' }),
    'notes/b.md': noteText({ uuid: 'b', title: 'B' }),
    'notes/paper.pdf': 'pdf',
  })
  setVaultFSInstance(vault.fs)
  await smartSync()
  await vi.waitFor(async () => expect(await getVaultAssetIndexRecords()).toHaveLength(1))
  await settle()
  vault.resetCalls()
  stop = startVaultLiveRefresh(() => ROOT, { fsDebounceMs: DEBOUNCE_MS, focusThrottleMs: 0, onSynced })
})

afterEach(async () => {
  stop()
  vault.afterWalk = null
  await settle()
  await deleteDb()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const settle = () => new Promise(resolve => setTimeout(resolve, DEBOUNCE_MS * 5))
const titleOf = async (path: string) => (await getNodeByPath(path))?.title
/** Hold the next walk open once it has its list; returns the release. */
function holdNextWalk(): () => void {
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  vault.afterWalk = () => { vault.afterWalk = null; return held }
  return release
}

describe('vault live refresh', () => {
  it('indexes an outside edit without walking the vault', async () => {
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'Edited', updated: 2 }))
    emit('change', 'notes/a.md')
    await vi.waitFor(async () => expect(await titleOf('notes/a.md')).toBe('Edited'))
    await settle()
    expect(vault.calls).toEqual({ walk: 0, read: ['notes/a.md'], write: [] })
    expect(onSynced).not.toHaveBeenCalled()
  })

  it('syncs the whole vault on focus', async () => {
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'From another device', updated: 2 }))
    focus()
    await vi.waitFor(() => expect(onSynced).toHaveBeenCalledWith('focus'))
    expect(vault.calls.walk).toBe(1)
    expect(await titleOf('notes/a.md')).toBe('From another device')
  })

  it('indexes a save made in the app without walking the vault', async () => {
    recordSelfWriteBlock('notes/a.md')
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'Saved here', updated: 2 }))
    emit('change', 'notes/a.md')
    await vi.waitFor(async () => expect(await titleOf('notes/a.md')).toBe('Saved here'))
    expect(vault.calls.walk).toBe(0)
  })

  it('settles after healing a note: one more update, no more writes', async () => {
    setCapabilityFeatureFlag('yaml_fields_auto_heal_enabled', true)
    // The watcher reports every write, the app's own included.
    const write = vault.fs.write
    vault.fs.write = async (path, data) => { await write(path, data); emit('change', path) }

    const note = createNote({ type: 'thought', title: 'Derived' })
    note.frontmatter.derived_from = ['notes/a.md']
    vault.put('notes/derived.md', stringifyNote(note))
    emit('add', 'notes/derived.md')
    // the update the healing write asks for has run; anything after it would be a loop
    await vi.waitFor(() => expect(vault.calls.read).toHaveLength(2))
    await settle()
    expect(vault.files.get('notes/derived.md')).toContain('[[notes/a]]')
    expect(vault.calls).toEqual({
      walk: 0,
      read: ['notes/derived.md', 'notes/derived.md'],
      write: ['notes/derived.md'],
    })
  })

  it('does not lose a change that arrives while a sync is running', async () => {
    const release = holdNextWalk()
    focus()
    await vi.waitFor(() => expect(vault.calls.walk).toBe(1))
    vault.put('notes/c.md', noteText({ uuid: 'c', title: 'Came during the sync' }))
    emit('add', 'notes/c.md')
    await settle()
    release()
    await vi.waitFor(async () => expect(await titleOf('notes/c.md')).toBe('Came during the sync'))
    expect(vault.calls.walk).toBe(1)
  })

  it('runs one more sync for any number of focuses during one', async () => {
    const release = holdNextWalk()
    focus()
    await vi.waitFor(() => expect(vault.calls.walk).toBe(1))
    focus()
    await new Promise(resolve => setTimeout(resolve, 2))
    focus()
    release()
    // Both have run, however long they take; a third would come within the time after.
    await vi.waitFor(() => expect(onSynced).toHaveBeenCalledTimes(2))
    await settle()
    expect(vault.calls.walk).toBe(2)
  })

  it('falls back to a whole-vault sync when a file could not be read, and reads it later', async () => {
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'Second try', updated: 2 }))
    vault.failReads.add('notes/a.md')
    emit('change', 'notes/a.md')
    await vi.waitFor(() => expect(onSynced).toHaveBeenCalledWith('fs'))
    expect(vault.calls.walk).toBe(1)

    vault.failReads.clear()
    focus()
    await vi.waitFor(async () => expect(await titleOf('notes/a.md')).toBe('Second try'))
  })

  it('falls back to a whole-vault sync for a folder, and for a path it cannot place', async () => {
    emit('unlinkDir', 'notes/old')
    await vi.waitFor(() => expect(vault.calls.walk).toBe(1))
    await settle()
    emitAbsolute('change', '/other/x.md')
    await vi.waitFor(() => expect(vault.calls.walk).toBe(2))
  })
})
