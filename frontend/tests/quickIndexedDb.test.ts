import '../scripts/agent/quickIndexedDb'
import 'fake-indexeddb/auto'
import Dexie, { type Table } from 'dexie'
import { expect, it } from 'vitest'

interface Note { id: number; key: string; tags: string[]; size: number }

it('every index has the rows of the notes that are there, whatever was replaced and removed', async () => {
  const db = new Dexie('quick')
  db.version(1).stores({ notes: 'id, &key, *tags, size' })
  const notes = db.table('notes') as Table<Note, number>
  const there = new Map<number, Note>()
  let seed = 7
  const next = (below: number) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) % below
  for (let step = 0; step < 400; step += 1) {
    const id = next(40)
    if (next(4) === 0) {
      there.delete(id)
      await notes.delete(id)
    } else {
      const note = { id, key: `k${id}-${next(3)}`, tags: [...new Set([`t${next(5)}`, `t${next(5)}`])], size: next(6) }
      there.set(id, note)
      await notes.put(note)
    }
    if (step === 200) { await notes.where('size').equals(2).delete(); for (const [own, { size }] of there) if (size === 2) there.delete(own) }
    if (step === 300) { await notes.clear(); there.clear() }
  }
  const all = [...there.values()]
  expect(all.length).toBeGreaterThan(15)
  const ids = (found: Note[]) => found.map(({ id }) => id).sort((a, b) => a - b)
  expect(await notes.count()).toBe(all.length)
  for (let at = 0; at < 6; at += 1) {
    expect(ids(await notes.where('size').equals(at).toArray())).toEqual(ids(all.filter(({ size }) => size === at)))
    expect(ids(await notes.where('tags').equals(`t${at}`).toArray())).toEqual(ids(all.filter(({ tags }) => tags.includes(`t${at}`))))
  }
  for (const note of all) expect(await notes.where('key').equals(note.key).first()).toEqual(note)
  expect(await notes.orderBy('size').count()).toBe(all.length)

  // A key another note has is refused, and nothing of the refused note stays
  const [one, two] = all
  await expect(notes.put({ ...one, key: two.key, size: 99 })).rejects.toThrow()
  expect(await notes.where('size').equals(99).count()).toBe(0)
  expect(await notes.get(one.id)).toEqual(one)
  expect(await notes.where('key').equals(one.key).first()).toEqual(one)
})
