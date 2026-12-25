import { beforeEach, describe, expect, it } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import {
  addTabRecordOrch,
  appendTabJournalEntryOrch,
  appendTabLogRowOrch,
  defineTabJournalOrch,
  defineTabThingsOrch,
  loadTabJournalOrch,
  setTabThingAsideOrch,
  tabThingCollectionOrch,
  tabThingJournalOrch,
  tabThingLogOrch,
  defineTabCollectionOrch,
  defineTabLogOrch,
  loadTabLogOrch,
  loadTabRecordsOrch,
  loadTabSettingsOrch,
  removeTabLogRowOrch,
  removeTabRecordOrch,
  resetTabDataCachesOrch,
  saveTabSettingsOrch,
  updateTabLogRowOrch,
  updateTabRecordOrch,
} from '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const books = defineTabCollectionOrch({
  tab: 'reading-list',
  name: 'books',
  fields: {
    author: tabField.text(),
    pages: tabField.number(),
    finished: tabField.boolean(),
    started: tabField.date(),
    tags: tabField.list(),
    status: tabField.choice(['to-read', 'reading', 'done'] as const),
  },
})

let vault: ReturnType<typeof createMemoryVaultFsBlock>

beforeEach(() => {
  resetVaultFSInstance()
  resetTabDataCachesOrch()
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
})

describe('tab records', () => {
  it('writes one readable note per item and reads it back typed', async () => {
    const added = await addTabRecordOrch(books, { title: 'Dune', author: 'Frank Herbert', pages: 612, started: '2026-12-01', tags: ['sci-fi'] })
    expect(added.id).toMatch(/^dune-[a-z0-9]{4}$/)
    expect(added.status).toBe('to-read')
    const text = vault.files.get(`personal-tabs/reading-list/books/${added.id}.md`)!
    expect(text.startsWith('---\ntitle: Dune\nauthor: Frank Herbert\npages: 612\n')).toBe(true)
    expect(text).toContain('tab_record: reading-list/books')

    const { records, unreadable } = await loadTabRecordsOrch(books)
    expect(unreadable).toEqual([])
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ title: 'Dune', pages: 612, finished: false, started: '2026-12-01', tags: ['sci-fi'] })
  })

  it('refuses an item with no name', async () => {
    await expect(addTabRecordOrch(books, { title: '   ' })).rejects.toThrow('needs a name')
    expect(vault.files.size).toBe(0)
  })

  it('applies a change to the file as it is on disk, keeping fields it does not know', async () => {
    const added = await addTabRecordOrch(books, { title: 'Dune', pages: 612 })
    const path = `personal-tabs/reading-list/books/${added.id}.md`
    // Someone else (Obsidian, an agent, another device) edits the note after the tab read it.
    vault.files.set(path, vault.files.get(path)!.replace('pages: 612', 'pages: 700\nrating: 5').replace(/\n$/, '\nMy notes.\n'))

    const updated = await updateTabRecordOrch(books, added.id, { status: 'reading' })
    expect(updated).toMatchObject({ pages: 700, status: 'reading', body: 'My notes.\n' })
    const text = vault.files.get(path)!
    expect(text).toContain('rating: 5')
    expect(text).toContain('My notes.')
  })

  it('reads a mistyped field as its fallback and a hand-written day as a day', async () => {
    vault.files.set('personal-tabs/reading-list/books/by-hand.md', '---\ntitle: By hand\npages: lots\nstarted: 2026-11-05\nstatus: abandoned\n---\n')
    const { records } = await loadTabRecordsOrch(books)
    expect(records[0]).toMatchObject({ id: 'by-hand', pages: null, started: '2026-11-05', status: 'to-read' })
  })

  it('reports a file it cannot read and never overwrites it', async () => {
    const broken = '---\ntitle: [unclosed\n---\nkeep me\n'
    vault.files.set('personal-tabs/reading-list/books/broken.md', broken)
    const { records, unreadable } = await loadTabRecordsOrch(books)
    expect(records).toEqual([])
    expect(unreadable).toHaveLength(1)
    expect(unreadable[0].path).toBe('personal-tabs/reading-list/books/broken.md')
    await expect(updateTabRecordOrch(books, 'broken', { pages: 1 })).rejects.toThrow('nothing was changed')
    expect(vault.files.get('personal-tabs/reading-list/books/broken.md')).toBe(broken)
  })

  it('removes by moving aside, and puts back byte for byte', async () => {
    const added = await addTabRecordOrch(books, { title: 'Dune', body: 'notes' })
    const path = `personal-tabs/reading-list/books/${added.id}.md`
    const before = vault.files.get(path)
    const removal = await removeTabRecordOrch(books, added.id)
    expect(vault.files.has(path)).toBe(false)
    expect(vault.files.get(`personal-tabs/reading-list/books/_removed/${added.id}.md`)).toBe(before)
    expect((await loadTabRecordsOrch(books)).records).toEqual([])

    const restored = await removal.restore()
    expect(restored.title).toBe('Dune')
    expect(vault.files.get(path)).toBe(before)
    expect(vault.files.has(`personal-tabs/reading-list/books/_removed/${added.id}.md`)).toBe(false)
  })

  it('does not lose either of two changes made at once', async () => {
    const added = await addTabRecordOrch(books, { title: 'Dune' })
    await Promise.all([
      updateTabRecordOrch(books, added.id, { pages: 612 }),
      updateTabRecordOrch(books, added.id, { finished: true }),
    ])
    const { records } = await loadTabRecordsOrch(books)
    expect(records[0]).toMatchObject({ pages: 612, finished: true })
  })

  it('leaves empty fields out of the file, but keeps a cleared field cleared when its fallback is not empty', async () => {
    const plain = await addTabRecordOrch(books, { title: 'Plain' })
    const text = vault.files.get(`personal-tabs/reading-list/books/${plain.id}.md`)!
    expect(text).not.toContain('author:')
    expect(text).not.toContain('tags:')
    expect(text).not.toContain('pages:')

    const goals = defineTabCollectionOrch({ tab: 'reading-list', name: 'goals', fields: { target: tabField.number(12) } })
    const goal = await addTabRecordOrch(goals, { title: 'This year' })
    expect(goal.target).toBe(12)
    await updateTabRecordOrch(goals, goal.id, { target: null })
    expect((await loadTabRecordsOrch(goals)).records[0].target).toBeNull()
  })

  it('refuses names that would collide or escape the folder', () => {
    expect(() => defineTabCollectionOrch({ tab: '../x', name: 'a', fields: {} })).toThrow()
    // @ts-expect-error the types refuse it too
    expect(() => defineTabCollectionOrch({ tab: 'x', name: 'a', fields: { title: tabField.text() } })).toThrow('already has')
  })
})

describe('tab log', () => {
  const weights = defineTabLogOrch({ tab: 'health', name: 'weight', columns: { day: tabField.date(), kg: tabField.number(), note: tabField.text() } })

  it('appends, changes and removes rows by id, keeping columns it does not know', async () => {
    const first = await appendTabLogRowOrch(weights, { day: '2026-12-01', kg: 70.5, note: 'after "run", tired' })
    await appendTabLogRowOrch(weights, { day: '2026-12-02', kg: 70.1 })
    const path = 'personal-tabs/health/weight.csv'
    expect(vault.files.get(path)!.split('\n')[0]).toBe('id,day,kg,note')
    // A column added by hand survives later writes.
    vault.files.set(path, vault.files.get(path)!.split('\n').map((line, index) => (line ? `${line},${index === 0 ? 'mood' : 'ok'}` : line)).join('\n'))

    await updateTabLogRowOrch(weights, first.id, { kg: 70.4 })
    let { rows } = await loadTabLogOrch(weights)
    expect(rows.map(row => row.kg)).toEqual([70.4, 70.1])
    expect(rows[0].note).toBe('after "run", tired')
    expect(vault.files.get(path)).toContain(',ok')

    const removal = await removeTabLogRowOrch(weights, first.id)
    expect((await loadTabLogOrch(weights)).rows).toHaveLength(1)
    await removal.restore()
    rows = (await loadTabLogOrch(weights)).rows
    expect(rows.map(row => row.day)).toEqual(['2026-12-01', '2026-12-02'])
  })

  it('keeps a list item that holds a semicolon whole', async () => {
    const shopping = defineTabLogOrch({ tab: 'home', name: 'shopping', columns: { items: tabField.list() } })
    const { id } = await appendTabLogRowOrch(shopping, { items: ['milk; two', 'bread, brown'] })
    await appendTabLogRowOrch(shopping, { items: ['tea', 'rice'] })
    expect((await loadTabLogOrch(shopping)).rows.map(row => row.items)).toEqual([['milk; two', 'bread, brown'], ['tea', 'rice']])
    expect(vault.files.get(shopping.path)).toMatch(/,tea; rice$/m)
    await updateTabLogRowOrch(shopping, id, { items: ['milk'] })
    expect((await loadTabLogOrch(shopping)).rows[0].items).toEqual(['milk'])
  })

  it('reports a log it cannot read and leaves it alone', async () => {
    vault.files.set('personal-tabs/health/weight.csv', 'day,kg\n2026-12-01,70\n')
    const loaded = await loadTabLogOrch(weights)
    expect(loaded.unreadable).toHaveLength(1)
    await expect(appendTabLogRowOrch(weights, { kg: 1 })).rejects.toThrow('nothing was changed')
    expect(vault.files.get('personal-tabs/health/weight.csv')).toBe('day,kg\n2026-12-01,70\n')
  })
})

describe('tab settings', () => {
  it('saves part of the settings and keeps the rest', async () => {
    await saveTabSettingsOrch('health', { unit: 'kg' })
    await saveTabSettingsOrch('health', { goal: 68 })
    expect((await loadTabSettingsOrch('health', { unit: 'lb', goal: 0, view: 'chart' })).settings).toEqual({ unit: 'kg', goal: 68, view: 'chart' })
  })

  it('reads a broken settings file as the defaults and will not overwrite it', async () => {
    vault.files.set('personal-tabs/health/settings.json', '{oops')
    const loaded = await loadTabSettingsOrch('health', { unit: 'lb' })
    expect(loaded.settings).toEqual({ unit: 'lb' })
    expect(loaded.unreadable).toHaveLength(1)
    await expect(saveTabSettingsOrch('health', { unit: 'kg' })).rejects.toThrow('nothing was changed')
  })
})

describe('a folder the tab names', () => {
  it('keeps the notes where the person keeps that part of their life', async () => {
    const trips = defineTabCollectionOrch({ tab: 'travel', name: 'trips', folder: 'life/travel/trips', fields: { year: tabField.number() } })
    const added = await addTabRecordOrch(trips, { title: 'Lisbon', year: 2026 })
    expect(added.path).toBe(`life/travel/trips/${added.id}.md`)
    expect((await loadTabRecordsOrch(trips)).records).toHaveLength(1)
  })

  it('refuses a folder that climbs out of the vault or hides', () => {
    for (const folder of ['../outside', '/abs', 'a/../b', '.hidden/x', 'a//b']) {
      expect(() => defineTabCollectionOrch({ tab: 'travel', name: 'trips', folder, fields: {} }), folder).toThrow()
    }
  })
})

describe('a field name the files cannot hold', () => {
  it('is refused by the types, and when the tab opens', () => {
    const base = { tab: 'travel', name: 'trips' }
    // Each line below fails the type check if the types ever stop saying it.
    // @ts-expect-error a capital
    expect(() => defineTabCollectionOrch({ ...base, fields: { copyOf: tabField.text() } })).toThrow('copy_of')
    // @ts-expect-error a dash
    expect(() => defineTabThingsOrch({ ...base, fields: { 'copy-of': tabField.text() } })).toThrow('underscores')
    // @ts-expect-error a name every item has
    expect(() => defineTabLogOrch({ ...base, columns: { title: tabField.text() } })).toThrow('already has')
    // @ts-expect-error the same inside one thing
    expect(() => tabThingLogOrch(defineTabThingsOrch({ ...base, fields: {} }), 'oslo-1', { name: 'days', columns: { rainMm: tabField.number() } })).toThrow('underscores')
    expect(defineTabLogOrch({ ...base, columns: { copy_of: tabField.text(), line2: tabField.number() } }).name).toBe('trips')
  })
})

describe('fields the tab did not declare', () => {
  it('are handed to the page as well as kept on save', async () => {
    vault.files.set('personal-tabs/reading-list/books/by-agent.md', '---\ntitle: By agent\nrating: 5\nrecommended_by: Sam\npages: 100\n---\n')
    const { records } = await loadTabRecordsOrch(books)
    expect(records[0].extra).toEqual({ rating: 5, recommended_by: 'Sam' })
    await updateTabRecordOrch(books, 'by-agent', { pages: 120 })
    expect(vault.files.get('personal-tabs/reading-list/books/by-agent.md')).toContain('recommended_by: Sam')
  })
})

describe('a note as another program wrote it', () => {
  it('keeps its fields where Windows put its mark before them', async () => {
    vault.files.set('personal-tabs/reading-list/books/dune.md', '\uFEFF---\r\ntitle: "Dune: one"\r\npages: 612\r\n---\r\nLent to Ida.\r\n')
    expect((await loadTabRecordsOrch(books)).records[0]).toMatchObject({ title: 'Dune: one', pages: 612, body: 'Lent to Ida.\n' })
    await updateTabRecordOrch(books, 'dune', { pages: 613 })
    const text = vault.files.get('personal-tabs/reading-list/books/dune.md')!
    expect(text.match(/^---$/gm)).toHaveLength(2)
    expect(text).toContain('title: "Dune: one"')
  })
})

describe('what a spreadsheet or a hand wrote', () => {
  it('a tick is a tick after Excel has saved the file, which writes TRUE', async () => {
    const list = defineTabLogOrch({ tab: 'shop', name: 'list', columns: { item: tabField.text(), got: tabField.boolean() } })
    vault.files.set(list.path, 'id,item,got\r\na,Milk,TRUE\r\nb,Eggs,FALSE\r\nc,Salt,Yes\r\n')
    expect((await loadTabLogOrch(list)).rows.map(row => row.got)).toEqual([true, false, true])
  })

  it('days and amounts that Excel wrote its own way are said, and stay in the file', async () => {
    const paid = defineTabLogOrch({ tab: 'flat', name: 'paid', columns: { day: tabField.date(), eur: tabField.number(), note: tabField.text() } })
    vault.files.set(paid.path, 'id,day,eur,note\r\na,12/1/26,"1,234.50",\r\nb,2026-12-02,12,tap\r\nc,,,later\r\n')
    const { rows, unreadable } = await loadTabLogOrch(paid)
    expect(rows.map(row => row.eur)).toEqual([null, 12, null])
    expect(unreadable).toEqual([{ path: paid.path, reason: 'day "12/1/26" should be like 2026-12-01 (2 such values)' }])
    await updateTabLogRowOrch(paid, 'a', { note: 'tiles' })
    expect(vault.files.get(paid.path)).toContain('a,12/1/26,"1,234.50",tiles')
  })

  it('a thing whose folder has a name no id can have is said, not left out', async () => {
    const plants = defineTabThingsOrch({ tab: 'garden', name: 'plants', fields: {} })
    vault.files.set('personal-tabs/garden/plants/Boston Fern/Boston Fern.md', '---\ntitle: Boston Fern\n---\n')
    vault.files.set('personal-tabs/garden/plants/My photos/a.txt', 'no thing')
    const { records, unreadable } = await loadTabRecordsOrch(plants)
    expect(records).toEqual([])
    expect(unreadable).toEqual([{ path: 'personal-tabs/garden/plants/Boston Fern/Boston Fern.md', reason: expect.stringContaining('boston-fern') }])
  })
})

describe('things: a folder per item', () => {
  const plants = defineTabThingsOrch({ tab: 'garden', name: 'plants', fields: { room: tabField.text() } })

  it('gives each thing its own folder, and its own files inside it', async () => {
    const fern = await addTabRecordOrch(plants, { title: 'Boston fern', room: 'Bathroom' })
    expect(fern.path).toBe(`personal-tabs/garden/plants/${fern.id}/${fern.id}.md`)

    const watering = tabThingLogOrch(plants, fern.id, { name: 'watering', columns: { day: tabField.date(), ml: tabField.number() }, key: 'day' })
    await appendTabLogRowOrch(watering, { day: '2026-12-01', ml: 200 })
    const care = tabThingJournalOrch(plants, fern.id, 'care')
    await appendTabJournalEntryOrch(care, { day: '2026-12-02', text: 'Moved to the bathroom.' })
    const photos = tabThingCollectionOrch(plants, fern.id, { name: 'notes', fields: {} })
    await addTabRecordOrch(photos, { title: 'New frond' })

    const paths = [...vault.files.keys()].map(path => path.replace(`personal-tabs/garden/plants/${fern.id}/`, '')).sort()
    expect(paths.filter(path => !path.startsWith('notes/'))).toEqual([`${fern.id}.md`, 'care.md', 'watering.csv'].sort())
    expect(paths.filter(path => path.startsWith('notes/'))).toHaveLength(1)
    // The files inside a thing are not mistaken for things.
    expect((await loadTabRecordsOrch(plants)).records.map(plant => plant.title)).toEqual(['Boston fern'])
  })

  it('sets a thing aside instead of removing it, leaving every file where it was', async () => {
    const fern = await addTabRecordOrch(plants, { title: 'Boston fern' })
    await appendTabLogRowOrch(tabThingLogOrch(plants, fern.id, { name: 'watering', columns: { day: tabField.date() } }), { day: '2026-12-01' })
    const before = new Set(vault.files.keys())
    await expect(removeTabRecordOrch(plants, fern.id)).rejects.toThrow('set aside')

    expect((await setTabThingAsideOrch(plants, fern.id, true)).setAside).toBe(true)
    expect(new Set(vault.files.keys())).toEqual(before)
    expect((await loadTabRecordsOrch(plants)).records[0].setAside).toBe(true)
    expect(vault.files.get(fern.path)).toContain('set_aside: true')

    await setTabThingAsideOrch(plants, fern.id, false)
    expect(vault.files.get(fern.path)).not.toContain('set_aside')
    expect((await loadTabRecordsOrch(plants)).records[0].setAside).toBe(false)
  })

  it('shows a thing whatever the length of its name, and its files with it', async () => {
    const titles = [34, 35, 36, 40, 41, 200].map(length => 'a'.repeat(length))
    titles.push('The one we sang at the very end of the summer concert by the lake')
    for (const title of titles) await addTabRecordOrch(plants, { title })
    const { records } = await loadTabRecordsOrch(plants)
    expect(records.map(plant => plant.title).sort()).toEqual([...titles].sort())
    for (const { id } of records) {
      const log = tabThingLogOrch(plants, id, { name: 'watering', columns: { day: tabField.date() } })
      await appendTabLogRowOrch(log, { day: '2026-12-01' })
      expect((await loadTabLogOrch(log)).rows).toHaveLength(1)
    }
  })

  it('shows what was saved under a long folder name before', async () => {
    const id = 'the-one-we-sang-at-the-very-end-of-the-s-k3f9'
    expect(id.length).toBeGreaterThan(40)
    vault.files.set(`personal-tabs/garden/plants/${id}/${id}.md`, '---\ntitle: The long one\n---\n')
    // Not things: what was removed, what is hidden, a climb.
    vault.files.set('personal-tabs/garden/plants/_removed/_removed.md', '---\ntitle: Gone\n---\n')
    expect((await loadTabRecordsOrch(plants)).records.map(plant => plant.title)).toEqual(['The long one'])
    for (const bad of ['../up', '_removed', '', 'a/b']) expect(() => tabThingJournalOrch(plants, bad, 'care'), bad).toThrow()
  })

  it('ignores a folder that has no note of its own', async () => {
    vault.files.set('personal-tabs/garden/plants/scratch/readme.txt', 'not a plant')
    expect(await loadTabRecordsOrch(plants)).toEqual({ records: [], unreadable: [] })
  })
})

describe('a log with a key', () => {
  const steps = defineTabLogOrch({ tab: 'health', name: 'steps', columns: { day: tabField.date(), count: tabField.number(), note: tabField.text() }, key: 'day' })

  it('Undo of a removed day does not make a second row where the day was filled again', async () => {
    const first = await appendTabLogRowOrch(steps, { day: '2026-12-01', count: 4000 })
    const removal = await removeTabLogRowOrch(steps, first.id)
    await appendTabLogRowOrch(steps, { day: '2026-12-01', count: 9000 })
    await expect(removal.restore()).rejects.toThrow('already')
    expect((await loadTabLogOrch(steps)).rows.map(row => row.count)).toEqual([9000])
  })

  it('a row is not moved onto a day that has one', async () => {
    await appendTabLogRowOrch(steps, { day: '2026-12-01', count: 4000 })
    const second = await appendTabLogRowOrch(steps, { day: '2026-12-02', count: 9000 })
    await expect(updateTabLogRowOrch(steps, second.id, { day: '2026-12-01' })).rejects.toThrow('already')
    expect((await loadTabLogOrch(steps)).rows.map(row => row.day)).toEqual(['2026-12-01', '2026-12-02'])
    // The day it has already, and an empty one, are no clash
    await updateTabLogRowOrch(steps, second.id, { day: '2026-12-02', count: 9100 })
    await updateTabLogRowOrch(steps, second.id, { day: '2026-12-03' })
    expect((await loadTabLogOrch(steps)).rows[1]).toMatchObject({ day: '2026-12-03', count: 9100 })
  })

  it('keeps one row a day: a second entry for the day replaces the first, in place', async () => {
    await appendTabLogRowOrch(steps, { day: '2026-12-01', count: 4000, note: 'morning' })
    await appendTabLogRowOrch(steps, { day: '2026-12-02', count: 9000 })
    const again = await appendTabLogRowOrch(steps, { day: '2026-12-01', count: 7500 })
    const { rows } = await loadTabLogOrch(steps)
    expect(rows.map(row => [row.day, row.count])).toEqual([['2026-12-01', 7500], ['2026-12-02', 9000]])
    // What the second entry did not mention is kept.
    expect(rows[0].note).toBe('morning')
    expect(again.id).toBe(rows[0].id)
  })

  it('refuses a key that is not a column', () => {
    expect(() => defineTabLogOrch({ tab: 'health', name: 'x', columns: { day: tabField.date() }, key: 'nope' as 'day' })).toThrow()
  })
})

describe('a journal', () => {
  const plan = defineTabJournalOrch({ tab: 'health', name: 'plan' })

  it('only ever adds: an earlier entry is never rewritten', async () => {
    await appendTabJournalEntryOrch(plan, { day: '2026-12-01', text: 'Run three times a week.' })
    const first = vault.files.get('personal-tabs/health/plan.md')!
    await appendTabJournalEntryOrch(plan, { day: '2026-12-08', text: 'Twice is what actually happens.' })
    await appendTabJournalEntryOrch(plan, { day: '2026-12-08', text: 'And never on Mondays.' })
    const text = vault.files.get('personal-tabs/health/plan.md')!
    expect(text.startsWith(first)).toBe(true)
    const { entries } = await loadTabJournalOrch(plan)
    expect(entries.map(entry => entry.id)).toEqual(['2026-12-01#1', '2026-12-08#1', '2026-12-08#2'])
    expect(entries[2].text).toBe('And never on Mondays.')
  })

  it('shows text written above the first date as one undated entry, and keeps it', async () => {
    vault.files.set('personal-tabs/health/plan.md', 'Written by hand before the tab existed.\n')
    await appendTabJournalEntryOrch(plan, { day: '2026-12-01', text: 'First dated entry.' })
    const { entries } = await loadTabJournalOrch(plan)
    expect(entries).toEqual([
      { id: 'undated', day: null, text: 'Written by hand before the tab existed.' },
      { id: '2026-12-01#1', day: '2026-12-01', text: 'First dated entry.' },
    ])
  })

  it('refuses an empty entry and a day that is not a day', async () => {
    await expect(appendTabJournalEntryOrch(plan, { text: '  ' })).rejects.toThrow()
    await expect(appendTabJournalEntryOrch(plan, { text: 'x', day: 'tomorrow' })).rejects.toThrow()
    expect(vault.files.size).toBe(0)
  })
})

describe('a file that cannot be read for a moment', () => {
  // What a phone sees while iCloud does not answer: no listing, no bytes.
  const goesAway = (vault: ReturnType<typeof createMemoryVaultFsBlock>) => {
    vault.fs.exists = async () => { throw new Error('no answer') }
    vault.fs.read = async () => { throw new Error('no answer') }
  }
  // The listing alone fails: the file is there and reads.
  const notListed = (vault: ReturnType<typeof createMemoryVaultFsBlock>) => { vault.fs.exists = async () => false }

  for (const [name, breakIt] of [['answers nothing', goesAway], ['is not listed', notListed]] as const) {
    it(`keeps its journal, log and settings when the vault ${name}`, async () => {
      resetVaultFSInstance()
      resetTabDataCachesOrch()
      const vault = createMemoryVaultFsBlock()
      setVaultFSInstance(vault.fs)
      const journal = defineTabJournalOrch({ tab: 'garden', name: 'thoughts' })
      const log = defineTabLogOrch({ tab: 'garden', name: 'water', columns: { litres: tabField.number() } })
      await appendTabJournalEntryOrch(journal, { text: 'the first thought', day: '2026-01-01' })
      await appendTabLogRowOrch(log, { litres: 7 })
      await saveTabSettingsOrch('garden', { unit: 'litres' })
      breakIt(vault)
      await appendTabJournalEntryOrch(journal, { text: 'the second', day: '2026-01-02' }).catch(() => undefined)
      await appendTabLogRowOrch(log, { litres: 8 }).catch(() => undefined)
      await saveTabSettingsOrch('garden', { zone: 'north' }).catch(() => undefined)
      expect(vault.files.get(journal.path)).toContain('the first thought')
      expect(vault.files.get(log.path)).toMatch(/,7$/m)
      expect(vault.files.get('personal-tabs/garden/settings.json')).toContain('"litres"')
    })
  }

  it('keeps cells a person typed under no heading', async () => {
    resetVaultFSInstance()
    resetTabDataCachesOrch()
    const log = defineTabLogOrch({ tab: 'garden', name: 'water', columns: { litres: tabField.number() } })
    const vault = createMemoryVaultFsBlock({ [log.path]: 'id,litres,,\nr1,7,by hand,\nr2,8,,and here\n' })
    setVaultFSInstance(vault.fs)
    await appendTabLogRowOrch(log, { litres: 9 })
    expect(vault.files.get(log.path)).toContain('r1,7,by hand,')
    expect(vault.files.get(log.path)).toContain('and here')
  })
})

describe('what a person or an agent wrote by hand', () => {
  it('changes and removes the row that was meant, when rows have no id or the same one', async () => {
    const log = defineTabLogOrch({ tab: 'garden', name: 'hand', columns: { day: tabField.date(), litres: tabField.number() } })
    vault.files.set(log.path, 'id,day,litres\nrow-a,2026-12-01,1\n,2026-12-02,2\n,2026-12-03,3\nrow-a,2026-12-04,4\n')
    const { rows } = await loadTabLogOrch(log)
    expect(new Set(rows.map(row => row.id)).size).toBe(4)
    expect(rows[0].id).toBe('row-a')
    vault.files.set(log.path, vault.files.get(log.path)!.replace('row-a,2026-12-01,1\n', 'row-a,2026-12-01,1\n,2026-11-30,9\n'))
    await updateTabLogRowOrch(log, rows[2].id, { litres: 33 })
    await removeTabLogRowOrch(log, rows[3].id)
    expect((await loadTabLogOrch(log)).rows.map(row => [row.day, row.litres])).toEqual([['2026-12-01', 1], ['2026-11-30', 9], ['2026-12-02', 2], ['2026-12-03', 33]])
  })

  it('keeps a title that is only a number or a day', async () => {
    const books = defineTabCollectionOrch({ tab: 'reading', name: 'books', fields: { status: tabField.text() } })
    vault.files.set('personal-tabs/reading/books/orwell.md', '---\ntitle: 1984\n---\nGood.\n')
    vault.files.set('personal-tabs/reading/books/trip.md', '---\ntitle: 2026-12-25\n---\n')
    expect((await loadTabRecordsOrch(books)).records.map(book => book.title).sort()).toEqual(['1984', '2026-12-25'])
    await updateTabRecordOrch(books, 'orwell', { status: 'read' })
    expect(vault.files.get('personal-tabs/reading/books/orwell.md')).toMatch(/title: ['"]?1984['"]?\n/)
  })
})

describe('what a person or an agent wrote in a note by hand', () => {
  const path = 'personal-tabs/reading-list/books/dune-0001.md'

  it('keeps a day written without quotes, in a text, in a list and in a field the tab does not know', async () => {
    vault.files.set(path, '---\ntitle: Dune\nauthor: 2026-12-25\ntags:\n  - 2026-12-25\n  - sand\nlent_on: 2026-12-24\n---\n')
    const kept = { author: '2026-12-25', tags: ['2026-12-25', 'sand'], extra: { lent_on: '2026-12-24' } }
    expect((await loadTabRecordsOrch(books)).records[0]).toMatchObject(kept)
    await updateTabRecordOrch(books, 'dune-0001', { pages: 412 })
    expect(vault.files.get(path)).not.toContain('T00:00')
    expect((await loadTabRecordsOrch(books)).records[0]).toMatchObject(kept)
  })

  it('keeps a value it cannot read when something else in the note is changed, until that field is', async () => {
    vault.files.set(path, '---\ntitle: Dune\npages: about 400\nstatus: lent out\n---\n')
    await updateTabRecordOrch(books, 'dune-0001', { author: 'Frank Herbert' })
    expect(vault.files.get(path)).toContain('pages: about 400')
    expect(vault.files.get(path)).toContain('status: lent out')
    await updateTabRecordOrch(books, 'dune-0001', { pages: 412, status: 'to-read' })
    expect(vault.files.get(path)).toContain('pages: 412')
    expect(vault.files.get(path)).toContain('status: to-read')
  })
})
