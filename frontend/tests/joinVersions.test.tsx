// @vitest-environment jsdom
// Two devices changed one note while apart, and iCloud keeps one version as the file and the other beside it.
// Opening the note loses neither. The shell's half is tried by scripts/ios-write/try.sh.
import 'fake-indexeddb/auto'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDocumentLoadBlock } from '@/components/lego_blocks/hooks/shared/useDocumentLoadBlock'
import { useOpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { joinVersionBlock } from '@/services/lego_blocks/units/joinVersionBlock'
import { getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { joinVersionsOrch } from '@/services/orchestrators/joinVersionsOrch'

const made = vi.hoisted(() => ({ now: null as null | ReturnType<typeof import('./helpers/madeUpPhoneBlock')['madeUpPhoneBlock']> }))
vi.mock('@capacitor/core', async original => {
  made.now = (await import('./helpers/madeUpPhoneBlock')).madeUpPhoneBlock()
  return { ...await original<object>(), registerPlugin: () => made.now!.shell }
})

const phone = () => made.now!.phone
const file = (name = 'a.md') => phone().files.get(`vault/${name}`)
const notes = () => [...phone().files.keys()].filter(name => !name.includes('/.')).sort()
const at = new Date(2026, 11, 24, 9).getTime()
const conflict = (here: string, there: string, name = 'a.md') => {
  phone().files.set(`vault/${name}`, here)
  phone().versions.set(name, [{ text: there, device: 'MacBook Pro', at }])
}
beforeEach(async () => {
  await import('@capacitor/core')
  Object.assign(phone(), { beforeSwap: null, writes: [], delays: [] })
  phone().files.clear(); phone().waits.clear(); phone().versions.clear()
  setVaultFSInstance(new CapacitorVaultFS('vault'))
})
afterEach(cleanup)

describe('the words of two versions', () => {
  it('are both there, what they share once, and a line typed on is not there twice', () => {
    expect(joinVersionBlock('# Trip\n\nBuy milk\nCall Ana\n', '# Trip\n\nBuy milk and eggs\nBook the train\n'))
      .toBe('# Trip\n\nBuy milk and eggs\nBook the train\n\nBuy milk\nCall Ana\n')
    expect(joinVersionBlock('# Trip\n\nBuy milk\n', '# Trip\n\nBuy milk and eggs\n')).toBe('# Trip\n\nBuy milk and eggs\n')
    expect(joinVersionBlock('one\n\nmine\n\nend\n', 'one\n\nend\n\ntheirs\n')).toBe('one\n\nmine\n\nend\n\ntheirs\n')
  })
  it('joined once more, nothing is added', () => {
    const [here, there] = ['# A\n\nfirst\nmine\nlast\n', '# A\n\ntheirs\nfirst\nlast\nmore\n']
    const once = joinVersionBlock(here, there)!
    expect([joinVersionBlock(once, there), joinVersionBlock(once, here)]).toEqual([once, once])
  })
  it('a header saved at another time is no difference, another property is one', () => {
    const note = (time: string, state: string, text: string) => `---\ntitle: A\nupdated_at: ${time}\nstatus: ${state}\n---\n\n${text}\n`
    expect(joinVersionBlock(note('2', 'open', 'mine'), note('1', 'open', 'mine\ntheirs'))).toBe(note('2', 'open', 'mine\ntheirs'))
    expect(joinVersionBlock(note('2', 'open', 'mine'), note('1', 'done', 'mine'))).toBeNull()
    // The first save of a note adds the line itself: no other properties for that
    expect(joinVersionBlock('---\ntitle: A\nupdated_at: 2\n---\n\nmine\n', '---\ntitle: A\n---\n\nmine\n')).toBe('---\ntitle: A\nupdated_at: 2\n---\n\nmine\n')
  })
  it('any two texts: every line of both is in it, or it says that it cannot', () => {
    let seed = 7
    const random = (below: number) => { seed = (seed * 48271) % 2147483647; return seed % below }
    const words = ['', '', 'a', 'b', 'a b', '- x', '- x y', '```', 'end']
    const some = () => Array.from({ length: random(9) }, () => words[random(words.length)]).join('\n')
    let couldNot = 0
    for (let turn = 0; turn < 3000; turn += 1) {
      const [here, there] = [some(), some()]
      const both = joinVersionBlock(here, there)
      if (both === null) { couldNot += 1; continue }
      for (const text of [here, there]) for (const line of text.split('\n')) expect(both).toContain(line)
    }
    expect(couldNot).toBeLessThan(300)
  })
})

describe('a note with another version beside it', () => {
  it('has both texts, is said once, and only then the version is settled', async () => {
    conflict('start\nmine\n', 'start\ntheirs\n')
    phone().waits.add('a.md')
    await expect(joinVersionsOrch('a.md', () => true)).rejects.toThrow()
    expect(phone().versions.get('a.md')).toHaveLength(1)
    phone().waits.clear()
    expect(await joinVersionsOrch('a.md', () => true)).toBe('This was also changed on “MacBook Pro”. Both texts are in it now.')
    expect(file()).toBe('start\ntheirs\nmine\n')
    expect(phone().versions.get('a.md')).toEqual([])
    expect(await joinVersionsOrch('a.md', () => true)).toBeNull()
  })
  it('stays unsettled when iCloud put another text in the file just after the join: it had the only copy', async () => {
    conflict('start\nmine\n', 'start\ntheirs\n')
    const fs = new CapacitorVaultFS('vault')
    const write = fs.write.bind(fs)
    fs.write = async (path, ...rest) => {
      await write(path, ...rest)
      if (path === 'a.md') phone().files.set('vault/a.md', 'start\nfrom the iPad\n')
    }
    setVaultFSInstance(fs)
    await expect(joinVersionsOrch('a.md', () => true)).rejects.toThrow('changed')
    expect(phone().versions.get('a.md')).toHaveLength(1)
    // The next look
    fs.write = write
    await joinVersionsOrch('a.md', () => true)
    for (const line of ['start', 'theirs', 'from the iPad']) expect(file()).toContain(line)
    expect(phone().versions.get('a.md') ?? []).toHaveLength(0)
  })
  it('that has all of it already is only settled', async () => {
    conflict('start\ntheirs\nmine\n', 'start\ntheirs\n')
    expect(await joinVersionsOrch('a.md', () => true)).toBeNull()
    expect([phone().writes, phone().versions.get('a.md')]).toEqual([[], []])
  })
  it('a drawing, or other properties: whole beside it, once, also when the app ended before it was settled', async () => {
    for (const [name, copy] of [['d.excalidraw.md', 'd (from MacBook Pro, 2026-12-24).excalidraw.md'], ['p.md', 'p (from MacBook Pro, 2026-12-24).md']]) {
      phone().files.clear()
      conflict('---\nstatus: open\n---\nx', '---\nstatus: done\n---\nx', name)
      const settle = vi.spyOn(CapacitorVaultFS.prototype, 'settleVersions').mockRejectedValueOnce(new Error('ended'))
      expect(await joinVersionsOrch(name, () => true)).toContain('That version is beside it: “')
      expect([file(copy), file(name), notes().length]).toEqual(['---\nstatus: done\n---\nx', '---\nstatus: open\n---\nx', 2])
      expect(phone().versions.get(name)).toHaveLength(1)
      settle.mockRestore()
      expect(await joinVersionsOrch(name, () => true)).toBeNull()
      expect([notes().length, phone().versions.get(name)]).toEqual([2, []])
    }
  })
  it('another file that has the name of the copy is not touched', async () => {
    conflict('---\nstatus: open\n---\n', '---\nstatus: done\n---\n')
    phone().files.set('vault/a (from MacBook Pro, 2026-12-24).md', 'something else')
    await joinVersionsOrch('a.md', () => true)
    expect(file('a (from MacBook Pro, 2026-12-24).md')).toBe('something else')
    expect(file('a (from MacBook Pro, 2026-12-24, 2).md')).toContain('done')
  })
})

describe('the open page', () => {
  const page = (hasChanges: () => boolean) => renderHook(() => {
    const open = useOpenFileBlock()
    const [mode, setMode] = useState<'view' | 'edit'>('view')
    useDocumentLoadBlock({ path: 'a.md', initialMode: 'view', setMode, isEditing: mode === 'edit' || hasChanges(), hasChanges, isExcalidrawDoc: false, file: open, onLoad: () => {} })
    return open
  })
  const sayings = () => getTabNoticesBlock().filter(({ text }) => text.includes('Both texts')).length
  it('shows both when it is opened, and when it is come back to', async () => {
    const before = sayings()
    conflict('start\nmine\n', 'start\ntheirs\n')
    const { result } = page(() => false)
    await waitFor(() => expect(result.current.content).toBe('start\ntheirs\nmine\n'))
    expect(sayings()).toBe(before + 1)
    phone().versions.set('a.md', [{ text: 'start\niPad\n', device: '', at }])
    dispatchGlobalSyncRefreshBlock({ source: 'unknown', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true })
    await waitFor(() => expect(result.current.content).toContain('iPad'))
    expect(result.current.content).toContain('mine')
  })
  it('puts nothing under what is being typed: that waits for the next look', async () => {
    conflict('start\nmine\n', 'start\ntheirs\n')
    const { result } = page(() => true)
    await waitFor(() => expect(result.current.content).toBe('start\nmine\n'))
    await new Promise(done => setTimeout(done, 30))
    expect([file(), phone().versions.get('a.md')!.length]).toEqual(['start\nmine\n', 1])
  })
})
