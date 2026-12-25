// @vitest-environment jsdom
// The kit's data, tried at random as a tab uses it: two pages of one tab and another device on one vault that is slow
// and fails now and then. Every write is looked at as it lands: it changes what was asked for and nothing else.
// Many seeds: TAB_WALK_SEEDS=500 npx vitest run tests/tabDataWalk.test.tsx. One: TAB_WALK_SEED=17.
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { useTabDraftBlock } from '@/components/lego_blocks/hooks/useTabDraftBlock'
import { useTabJournalBlock } from '@/components/lego_blocks/hooks/useTabJournalBlock'
import { useTabLogBlock } from '@/components/lego_blocks/hooks/useTabLogBlock'
import { useTabRecordsBlock } from '@/components/lego_blocks/hooks/useTabRecordsBlock'
import { useTabSettingsBlock } from '@/components/lego_blocks/hooks/useTabSettingsBlock'
import { useTabThingsBlock } from '@/components/lego_blocks/hooks/useTabThingsBlock'
import { RouteActivityStoreContextBlock } from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { forgetTabCacheMemoryBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'
import { parseMarkdownFrontmatterBlock } from '@/services/lego_blocks/units/markdownFrontmatterBlock'
import { dismissTabNoticeBlock, getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import {
  defineTabCollectionOrch, defineTabJournalOrch, defineTabLogOrch, defineTabThingsOrch, loadTabJournalOrch, loadTabLogOrch,
  loadTabRecordsOrch, loadTabSettingsOrch, resetTabDataCachesOrch, updateTabRecordOrch,
} from '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const fields = { note: tabField.text(), count: tabField.number(), tags: tabField.list() }
const beds = defineTabCollectionOrch({ tab: 'garden', name: 'beds', fields })
const plants = defineTabThingsOrch({ tab: 'garden', name: 'plants', fields })
const water = defineTabLogOrch({ tab: 'garden', name: 'water', columns: fields })
const diary = defineTabJournalOrch({ tab: 'garden', name: 'diary' })
const FIRST = { unit: 'l', goal: 0 }
const SETTINGS = 'personal-tabs/garden/settings.json'
const DRAFTED = `${beds.folder}/one.md`

const note = (id: string, more = '') => `---\n# ${id}, by hand\ntitle: ${id}\nby_hand: kept as is\nnested:\n  a: [1, 2]\n${more}---\n\nWords of ${id}\n`
const START: Record<string, string> = {
  [DRAFTED]: note('one'),
  [`${beds.folder}/two.md`]: note('two', 'count: 2\n'),
  [`${plants.folder}/fern/fern.md`]: note('fern'),
  [`${plants.folder}/moss/moss.md`]: note('moss'),
  [water.path]: 'id,note,count,tags,by_hand\nr1,,1,,mine\nr2,,2,,"mine, too"\n',
  [diary.path]: 'Above the days.\n\n### 2026-12-01\nFirst.\n',
  [SETTINGS]: '{\n  "unit": "l",\n  "by_hand": { "a": 1 }\n}\n',
}

type Parts = Map<string, string>
/** A file as its parts, each by a name: what a write changed is what differs between two of these. */
function partsOf(path: string, text: string | undefined): Parts {
  const parts: Parts = new Map()
  if (text === undefined) return parts
  if (path === water.path) {
    const [head, ...rows] = text.trimEnd().split('\n').map(line => (line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map(cell => cell.replace(/,$/, '')))
    for (const row of rows) for (const [at, name] of head.entries()) parts.set(`${row[0]}.${name}`, row[at] ?? '')
  } else if (path === SETTINGS) {
    for (const [name, value] of Object.entries(JSON.parse(text) as object)) parts.set(name, JSON.stringify(value))
  } else if (path === diary.path) parts.set('text', text)
  else {
    const { frontmatter, body } = parseMarkdownFrontmatterBlock(text, { asWritten: true })
    for (const [name, value] of Object.entries(frontmatter)) if (!['updated', 'created', 'id', 'tab_record'].includes(name)) parts.set(name, JSON.stringify(value))
    parts.set('body', body.trim())
    parts.set('# comment', String(text.includes(', by hand\n')))
  }
  return parts
}

function randomOf(seed: number): () => number {
  let state = seed * 2654435761 >>> 0
  return () => {
    state = state + 0x6D2B79F5 >>> 0
    let mixed = Math.imul(state ^ state >>> 15, state | 1)
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61)
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296
  }
}

const STEPS = ['record', 'record', 'record two', 'row', 'row', 'row two', 'thing', 'aside', 'setting', 'setting now', 'type', 'type', 'add record', 'add row', 'add entry',
  'remove record', 'remove row', 'undo', 'device', 'device', 'device row', 'behind', 'front', 'reload', 'close'] as const

async function walk(seed: number) {
  const random = randomOf(seed)
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(random() * from.length)]
  // Every third walk is one page alone, with reads that work: there nothing is left to a later look.
  const isAlone = seed % 3 === 0
  const steps: string[] = []
  const wrongs: string[] = []
  const wrong = (what: string) => { wrongs.push(`${what} [after step ${steps.length}]`) }
  // The disk's slowness and the app's own ids have their own chance, so that a walk is the same alone and after others
  const chance = randomOf(seed + 0.5)
  vi.spyOn(Math, 'random').mockImplementation(randomOf(seed + 0.25))
  vi.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z') })
  localStorage.clear()
  for (const { id } of getTabNoticesBlock()) dismissTabNoticeBlock(id)
  resetTabDataCachesOrch()
  forgetTabCacheMemoryBlock()
  const vault = createMemoryVaultFsBlock(START)
  const { files } = vault
  let isRough = true

  // What the app was asked for, by place: a value that lands there and was never asked for is somebody's change undone.
  const asked = new Map<string, Array<{ value: string; page: number; turn: number }>>()
  const landed = new Set<string>()
  const removals = new Set<string>()
  const added = new Set<string>()
  let turn = 0
  const ask = (path: string, part: string, value: string, page: number) => {
    turn += 1
    const place = `${path}#${part}`
    asked.set(place, [...asked.get(place) ?? [], { value, page, turn }])
    return `${place}=${value}`
  }
  const lookAt = (path: string, before: string | undefined, after: string | undefined) => {
    if (path.includes('/_removed/') || !path.startsWith('personal-tabs/')) return
    if (path === diary.path) {
      const more = (after ?? '').slice((before ?? '').length)
      if (!(after ?? '').startsWith(before ?? '')) wrong('the journal lost what stood in it')
      for (const { value } of asked.get(`${path}#text`) ?? []) if (more.includes(value)) landed.add(`${path}#text=${value}`)
      return
    }
    const [old, now] = [partsOf(path, before), partsOf(path, after)]
    // A new item or row, by the words it was added with
    const isNew = (part: string) => [...added].some(value => (path === water.path ? old.get(`${part.split('.')[0]}.id`) === undefined && now.get(`${part.split('.')[0]}.note`) === value : before === undefined && now.get('note') === JSON.stringify(value)))
    const isGone = (part: string) => removals.has(path) || removals.has(`${path}#${part.split('.')[0]}`)
    for (const part of new Set([...old.keys(), ...now.keys()])) {
      const [was, is] = [old.get(part), now.get(part)]
      if (was === is) continue
      const place = `${path}#${part}`
      landed.add(`${place}=${is}`)
      if (is === undefined ? isGone(part) || was === '[]' || was === '""' : was === undefined && (is === '' || part === '# comment' || isGone(part) || isNew(part))) continue
      const all = asked.get(place) ?? []
      const mine = all.find(({ value }) => value === is)
      const over = all.find(({ value }) => value === was)
      if (!mine) wrong(`${place} was put from ${was} to ${is}, which nobody asked for`)
      else if (over && over.page === mine.page && over.turn > mine.turn) wrong(`${place}: ${is} came back over ${was}, which was written later`)
    }
  }

  const { fs } = vault
  const rough = async () => {
    if (isRough) await new Promise(done => setTimeout(done, Math.floor(chance() ** 3 * 400)))
  }
  const failing = (what: string, often: number) => { if (isRough && chance() < often) throw new Error(`the disk is busy (${what})`) }
  // Every seventh walk: a write is in the file, and reading it back fails, once or for a while.
  const isHardToCheck = seed % 7 === 0
  const unchecked = new Map<string, number>()
  let isLeftUnread = false
  const later = randomOf(seed + 0.75)
  const { read, write, list, stat, exists, listFileStats } = fs
  const failBack = (path: string) => {
    const left = unchecked.get(path) ?? 0
    if (left === 0 || !isRough) return
    unchecked.set(path, left - 1)
    isLeftUnread = true
    throw new Error('the disk is busy (read back)')
  }
  const badRead = isAlone ? 0 : 0.04
  fs.read = async (path) => { await rough(); failing('read', badRead); failBack(path); const text = await read(path); await rough(); return text }
  fs.list = async (path) => { await rough(); failing('list', badRead); const all = await list(path); await rough(); return all }
  fs.stat = async (path) => { await rough(); failing('stat', badRead); return stat(path) }
  fs.exists = async (path) => { await rough(); return exists(path) }
  fs.listFileStats = async (path) => { await rough(); failing('stats', badRead); const all = await listFileStats!(path); await rough(); return all }
  fs.write = async (path, text, options) => {
    await rough()
    failing('write', 0.08)
    const before = files.get(path)
    if (typeof options?.expected === 'string' && before !== options.expected) throw new VaultFileChangedError(path, before === undefined)
    await write(path, text, options)
    lookAt(path, before, text)
    if (isHardToCheck && later() < 0.3) unchecked.set(path, later() < 0.6 ? 1 : 5)
    await rough()
  }
  const { delete: remove } = fs
  fs.delete = async (path) => { await rough(); failing('delete', 0.08); const before = files.get(path); await remove(path); lookAt(path, before, undefined) }
  setVaultFSInstance(fs)

  const open = (page: number) => {
    const listeners = new Set<() => void>()
    const store = { active: true, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
    const wrapper = ({ children }: { children: ReactNode }) => <RouteActivityStoreContextBlock.Provider value={store}>{children}</RouteActivityStoreContextBlock.Provider>
    const hook = renderHook(() => {
      const records = useTabRecordsBlock(beds)
      const drafted = records.records.find(record => record.id === 'one')
      return {
        records, things: useTabThingsBlock(plants), log: useTabLogBlock(water), journal: useTabJournalBlock(diary), settings: useTabSettingsBlock('garden', FIRST),
        draft: useTabDraftBlock(drafted?.body ?? '', async (body: string) => { await updateTabRecordOrch(beds, 'one', { body }) }),
      }
    }, { wrapper })
    return { page, ...hook, isOpen: true, undos: [] as Array<() => unknown>, unsaved: new Set<string>(), typed: null as string | null, show: (active: boolean) => { store.active = active; for (const listener of [...listeners]) listener() } }
  }
  const pages = isAlone ? [open(0)] : [open(0), open(1)]
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  await pass(3000)

  const saved = (isSaved: boolean, places: string[]) => {
    // Alone nobody else can have been in the way
    if (!isSaved && isAlone) for (const place of places) if (landed.has(place)) wrong(`"not saved" was said of ${place}, which is in the file`)
    if (isSaved) for (const place of places) if (!landed.has(place)) wrong(`"saved" was said of ${place}, which never came into the file`)
  }
  let words = 0
  const word = () => `w${words += 1}`
  /** Every added tag that was said to be saved. Alone nobody else writes, so none may go. */
  const tags = new Map<string, string[]>()

  const change = (page: ReturnType<typeof open>, kind: 'records' | 'things' | 'log', count: number) => {
    const now = page.result.current
    const items: Array<{ id: string; tags: string[] }> = kind === 'log' ? now.log.rows : kind === 'things' ? now.things.things : now.records.records
    if (items.length === 0) return 'nothing there'
    const item = pick(items)
    const path = kind === 'log' ? water.path : kind === 'things' ? `${plants.folder}/${item.id}/${item.id}.md` : `${beds.folder}/${item.id}.md`
    const part = (name: string) => (kind === 'log' ? `${item.id}.${name}` : name)
    const patch: { note?: string; count?: number; tags?: string[] } = {}
    const places: string[] = []
    let tag = ''
    for (const name of [...['note', 'count', 'tags']].sort(() => random() - 0.5).slice(0, count)) {
      const value = word()
      if (name === 'note') patch.note = value
      if (name === 'count') patch.count = 100 + (words += 1)
      if (name === 'tags') { tag = value; patch.tags = [...item.tags, value] }
      const next = patch[name as keyof typeof patch]
      const written = kind !== 'log' ? JSON.stringify(next) : Array.isArray(next) ? next.join('; ') : String(next)
      places.push(ask(path, part(name), written, page.page))
    }
    const key = `${path}#${part('tags')}`
    void (kind === 'log' ? now.log : kind === 'things' ? now.things : now.records).update(item.id, patch).then((isSaved) => {
      saved(isSaved, places)
      if (!isSaved && kind !== 'log') page.unsaved.add(`${kind}:${item.id}`)
      if (isSaved && tag) tags.set(key, [...tags.get(key) ?? [], tag])
    })
    return `${item.id} ${JSON.stringify(patch)}`
  }
  // With a row of the phone's in it by then, the file read back is another one: that stays an error.
  let phoned = 0
  const saidNot = (value: string, before: number) => { if (phoned === before && [...files].some(([path, text]) => !path.includes('/_removed/') && new RegExp(`\\b${value}\\b`).test(text))) wrong(`"could not add" was said of ${value}, which is there: adding it again makes two`) }
  const lastUndo = (page: ReturnType<typeof open>) => { const notice = getTabNoticesBlock().filter(({ action }) => action?.label === 'Undo').slice(-1)[0]; if (notice) page.undos.push(notice.action!.run) }

  const take = (step: typeof STEPS[number], page: ReturnType<typeof open>): string => {
    const now = page.result.current
    switch (step) {
      case 'record': return change(page, 'records', 1)
      case 'record two': return change(page, 'records', 2)
      case 'row': return change(page, 'log', 1)
      case 'row two': return change(page, 'log', 2)
      case 'thing': return change(page, 'things', 1)
      case 'aside': {
        const thing = pick([...now.things.things, ...now.things.aside])
        if (!thing) return 'nothing there'
        ask(`${plants.folder}/${thing.id}/${thing.id}.md`, 'set_aside', 'true', -1)
        removals.add(`${plants.folder}/${thing.id}/${thing.id}.md#set_aside`)
        void now.things.setAside(thing.id, !thing.setAside)
        return `${thing.id} ${!thing.setAside}`
      }
      case 'setting': {
        const goal = 100 + (words += 1)
        ask(SETTINGS, 'goal', String(goal), page.page)
        now.settings[1]({ goal })
        return String(goal)
      }
      case 'setting now': {
        const unit = word()
        ask(SETTINGS, 'unit', JSON.stringify(unit), page.page)
        now.settings[1](() => ({ unit }))
        return unit
      }
      case 'type': {
        const typed = `typed ${word()}`
        ask(DRAFTED, 'body', typed, page.page)
        page.typed = typed
        now.draft[1](typed)
        return typed
      }
      case 'add record': case 'add row': case 'add entry': {
        const value = word()
        added.add(value)
        const before = phoned
        if (step === 'add entry') {
          const place = ask(diary.path, 'text', `${value}.`, page.page)
          void now.journal.append(`${value}.`).then(isSaved => saved(isSaved, [place]))
        } else if (step === 'add row') {
          void now.log.append({ note: value }).then((row) => { if (row && !files.get(water.path)!.includes(value) && !removals.has(`${water.path}#${row.id}`)) wrong(`the added row ${value} is not in the file`); if (!row) saidNot(value, before) })
        } else void now.records.add({ title: `Bed ${value}`, note: value }).then((record) => { if (record && !files.has(record.path) && !removals.has(record.path)) wrong(`the added record ${value} is not in the file`); if (!record) saidNot(value, before) })
        return value
      }
      case 'remove record': case 'remove row': {
        const from = step === 'remove row' ? now.log.rows : now.records.records.filter(({ id }) => id !== 'one')
        if (from.length === 0) return 'nothing there'
        const { id } = pick(from)
        removals.add(step === 'remove row' ? `${water.path}#${id}` : `${beds.folder}/${id}.md`)
        void (step === 'remove row' ? now.log : now.records).remove(id).then((isOut) => { if (isOut) lastUndo(page) })
        return id
      }
      case 'undo': {
        const undo = page.undos.pop()
        if (undo) void undo()
        return undo ? '' : 'nothing there'
      }
      case 'device': case 'device row': {
        if (isAlone) return 'not alone'
        const path = step === 'device row' ? water.path : pick([...files.keys()].filter(name => name !== water.path && name !== diary.path && !name.includes('/_removed/')))
        const text = files.get(path)!
        const value = word()
        let next = text
        if (path === SETTINGS) { next = JSON.stringify({ ...JSON.parse(text) as object, phone: value }); ask(path, 'phone', JSON.stringify(value), -1) }
        else if (path === water.path) { next = `${text}d${turn},,,,${value}\n`; ask(path, `d${turn}.by_hand`, value, -1) }
        else { next = /^phone: .*$/m.test(text) ? text.replace(/^phone: .*$/m, `phone: ${value}`) : text.replace('---\n', `---\nphone: ${value}\n`); ask(path, 'phone', JSON.stringify(value), -1) }
        // The phone's own value may never come back once a newer one is there, nor be taken out.
        void write(path, next)
        phoned += 1
        return `${path} ${value}`
      }
      case 'behind': page.show(false); return ''
      case 'front': page.show(true); window.dispatchEvent(new Event('focus')); return ''
      case 'reload': void now.records.reload(); void now.log.reload(); return ''
      case 'close': {
        if (random() < 0.6) return 'not now'
        page.unmount()
        page.isOpen = false
        return ''
      }
    }
  }

  const length = 6 + Math.floor(random() * 25)
  for (let at = 0; at < length; at += 1) {
    const here = pages.filter(({ isOpen }) => isOpen)
    if (here.length === 0) break
    const page = pick(here)
    const step = pick(STEPS)
    let what = ''
    await act(async () => { what = take(step, page); await vi.advanceTimersByTimeAsync(0) })
    const ms = Math.floor(random() ** 2 * 900)
    steps.push(`${page.page ? 'B' : 'A'} ${step} ${what}, then ${ms} ms`)
    await pass(ms)
  }

  isRough = false
  await pass(5000)
  for (const page of pages.filter(({ isOpen }) => isOpen)) {
    // What could not be saved is still there, and goes with the next try.
    for (const one of page.unsaved) {
      const [kind, id] = one.split(':')
      await act(async () => { void page.result.current[kind as 'records' | 'things'].update(id, {}); await vi.advanceTimersByTimeAsync(100) })
    }
    if (page.typed !== null) await act(async () => { page.result.current.draft[1](page.result.current.draft[0]); await vi.advanceTimersByTimeAsync(1000) })
    if (!isAlone || isLeftUnread) await act(async () => { page.show(true); window.dispatchEvent(new Event('focus')); await vi.advanceTimersByTimeAsync(1000) })
  }
  await pass(1000)
  const isIn = <T,>(value: Promise<T>) => act(async () => { let done!: T; void value.then((it) => { done = it }); await vi.advanceTimersByTimeAsync(1000); return done })
  resetTabDataCachesOrch()
  const [records, things, rows, entries, settings] = [
    (await isIn(loadTabRecordsOrch(beds))).records, (await isIn(loadTabRecordsOrch(plants))).records, (await isIn(loadTabLogOrch(water))).rows,
    (await isIn(loadTabJournalOrch(diary))).entries, (await isIn(loadTabSettingsOrch('garden', FIRST))).settings,
  ]
  const same = (what: string, shown: unknown, inFile: unknown) => {
    if (JSON.stringify(shown) !== JSON.stringify(inFile)) wrong(`${what} on screen is not what the files say:\n    screen ${JSON.stringify(shown)}\n    files  ${JSON.stringify(inFile)}`)
  }
  const byId = (all: Array<{ id: string }>) => [...all].sort((a, b) => a.id.localeCompare(b.id))
  for (const { isOpen, result, page } of pages) {
    if (!isOpen) continue
    const now = result.current
    const name = page ? 'B' : 'A'
    // A removed bed that was changed before it went has nowhere to be saved.
    same(`${name}: records`, byId(now.records.records), byId(records))
    same(`${name}: things`, byId([...now.things.things, ...now.things.aside]), byId(things))
    same(`${name}: rows`, now.log.rows, rows)
    same(`${name}: entries`, now.journal.entries, entries)
    same(`${name}: settings`, Object.entries(now.settings[0]).sort(), Object.entries(settings).sort())
    same(`${name}: draft`, now.draft[0].trim(), records.find(({ id }) => id === 'one')?.body.trim())
  }
  // What was typed last on a page that is closed is in the file, or it is a draft.
  for (const { isOpen, typed } of pages) {
    const drafts = [...files].filter(([path]) => path.startsWith('.thinking-space/')).map(([, text]) => text).join('\n') + Object.values({ ...localStorage }).join('\n')
    if (!isOpen && typed !== null && !landed.has(`${DRAFTED}#body=${typed}`) && !drafts.includes(typed)) wrong(`"${typed}" was typed on a page that was closed, and is nowhere`)
  }
  if (isAlone) {
    for (const [place, all] of tags) {
      const [path, part] = place.split('#')
      const text = partsOf(path, files.get(path)).get(part)
      if (text !== undefined) for (const tag of all) if (!new RegExp(`\\b${tag}\\b`).test(text)) wrong(`the tag ${tag} was said to be saved and is gone from ${place}: ${text}`)
    }
  }
  cleanup()
  await pass(3000)
  return wrongs.length === 0 ? null : `seed ${seed}\n  ${steps.map((step, at) => `${at + 1}. ${step}`).join('\n  ')}\n  WRONG\n  ${wrongs.join('\n  ')}`
}

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); resetVaultFSInstance() })

const { TAB_WALK_SEED: one, TAB_WALK_SEEDS: many } = process.env
// Those that caught what is mended by now: a record or a row put back by an older read, an older change over a newer one,
// a draft that saved nothing more, "not saved" of what was in the file. And a few that caught nothing.
const CAUGHT = [27, 111, 180, 354, 408, 449, 465, 474, 42, 420, 2, 3]
const seeds = one ? [Number(one)] : many ? Array.from({ length: Number(many) }, (_, at) => at + 1) : CAUGHT

it('is all there after any walk', async () => {
  const failed: string[] = []
  for (const seed of seeds) {
    const what = await walk(seed)
    if (what) failed.push(what)
  }
  if (many) console.log(`${failed.map(text => text.split('WRONG\n')[1].split('\n').map(line => line.replace(/w?\d+/g, '#').slice(0, 110)).join('\n')).join('\n')}\n${failed.length} of ${seeds.length} walks went wrong: ${failed.map(text => text.match(/seed (\d+)/)![1]).join(" ")}`)
  expect(failed.sort((a, b) => a.split('\n').length - b.split('\n').length).slice(0, 4).join('\n\n')).toBe('')
}, 600_000)
