import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// A tab's log, journal and settings are read, changed and written whole. What happens when the
// file is not on this computer yet, and when another window or program writes it meanwhile.

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const LOG = 'personal-tabs/garden/water.csv'

/** The app's code as one window has it: its own modules, on the vault every window shares. */
async function openWindow() {
  vi.resetModules()
  const { setVaultFSInstance } = await import('@/services/lego_blocks/integrations/fsBlock')
  const { tabField } = await import('@/services/lego_blocks/units/tabRecordCodecBlock')
  const data = await import('@/services/orchestrators/tabDataOrch')
  setVaultFSInstance(vault.fs)
  return {
    ...data,
    log: data.defineTabLogOrch({ tab: 'garden', name: 'water', columns: { litres: tabField.number() } }),
    journal: data.defineTabJournalOrch({ tab: 'garden', name: 'thoughts' }),
  }
}

/** The browser's locks, which all windows of the app share. */
function sharedLocks() {
  const last = new Map<string, Promise<unknown>>()
  return { request: (name: string, work: () => Promise<unknown>) => {
    const next = (last.get(name) ?? Promise.resolve()).then(work, work)
    last.set(name, next.catch(() => undefined))
    return next
  } }
}

beforeEach(() => { vault = createMemoryVaultFsBlock() })
afterEach(() => { vi.unstubAllGlobals() })

describe('a file iCloud has not brought down', () => {
  it('is said to be unreadable, and no new file is written beside it', async () => {
    const page = await openWindow()
    for (const name of ['.water.csv', '.thoughts.md', '.settings.json']) vault.files.set(`personal-tabs/garden/${name}.icloud`, '')
    const loaded = await page.loadTabLogOrch(page.log)
    expect(loaded.unreadable).toEqual([{ path: LOG, reason: expect.stringContaining('iCloud') }])
    await expect(page.appendTabLogRowOrch(page.log, { litres: 8 })).rejects.toThrow(/nothing was changed.*iCloud/)
    await expect(page.appendTabJournalEntryOrch(page.journal, { text: 'dry' })).rejects.toThrow(/nothing was changed.*iCloud/)
    await expect(page.saveTabSettingsOrch('garden', { unit: 'litres' })).rejects.toThrow(/nothing was changed.*iCloud/)
    expect([...vault.files.keys()].every(path => path.endsWith('.icloud'))).toBe(true)
  })
})

describe('two windows writing one file', () => {
  it('keeps what both wrote', async () => {
    vi.stubGlobal('navigator', { locks: sharedLocks() })
    const [one, two] = [await openWindow(), await openWindow()]
    await Promise.all([one.appendTabLogRowOrch(one.log, { litres: 1 }), two.appendTabLogRowOrch(two.log, { litres: 2 })])
    await Promise.all([one, two].map((page, i) => page.appendTabJournalEntryOrch(page.journal, { text: `thought ${i}` })))
    await Promise.all([one.saveTabSettingsOrch('garden', { unit: 'litres' }), two.saveTabSettingsOrch('garden', { zone: 'north' })])
    expect((await one.loadTabLogOrch(one.log)).rows.map(row => row.litres).sort()).toEqual([1, 2])
    expect((await one.loadTabJournalOrch(one.journal)).entries.map(entry => entry.text).sort()).toEqual(['thought 0', 'thought 1'])
    expect((await one.loadTabSettingsOrch('garden', {})).settings).toEqual({ unit: 'litres', zone: 'north' })
  })
})

describe('another program writing the file while the tab does', () => {
  const afterFirstRead = (path: string, change: () => void) => {
    const read = vault.fs.read
    let done = false
    vault.fs.read = async (asked) => {
      const text = await read(asked)
      if (asked === path && !done) { done = true; change() }
      return text
    }
  }

  it('makes the change to the file as it is by then', async () => {
    const page = await openWindow()
    await page.appendTabLogRowOrch(page.log, { litres: 1 })
    afterFirstRead(LOG, () => { vault.files.set(LOG, `${vault.files.get(LOG)}by-hand,5\n`) })
    await page.appendTabLogRowOrch(page.log, { litres: 2 })
    expect((await page.loadTabLogOrch(page.log)).rows.map(row => row.litres)).toEqual([1, 5, 2])
  })

  it('writes nothing over a file that never stands still', async () => {
    const page = await openWindow()
    await page.appendTabLogRowOrch(page.log, { litres: 1 })
    const read = vault.fs.read
    let n = 0
    vault.fs.read = async (path) => { const text = await read(path); vault.files.set(path, `${text}r${n++},5\n`); return text }
    await expect(page.appendTabLogRowOrch(page.log, { litres: 2 })).rejects.toThrow('Nothing was saved')
    expect(vault.files.get(LOG)).not.toMatch(/,2$/m)
  })
})

describe('a choice that is a list', () => {
  it('gets what a function adds beside what the file holds by then, not in its place', async () => {
    const page = await openWindow()
    const defaults = { hidden: [] as string[], unit: 'litres' }
    await page.saveTabSettingsOrch('garden', now => ({ hidden: [...now.hidden, 'rose'] }), defaults)
    await page.saveTabSettingsOrch('garden', now => ({ hidden: [...now.hidden, 'fern'] }), defaults)
    expect((await page.loadTabSettingsOrch('garden', defaults)).settings).toEqual({ hidden: ['rose', 'fern'], unit: 'litres' })
  })
})
