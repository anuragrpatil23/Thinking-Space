// @vitest-environment jsdom
// Two windows draw on, rub out in and rename one note while something else writes words in it: some hundred steps
// from a fixed seed. After each, every stroke not rubbed out and every word is in the file, once.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useRuledNotebookFileBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookFileBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { saveOpenFilesBlock, tellFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const heard = vi.hoisted(() => new Set<() => void>())
vi.mock('@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock', async () => {
  const { useEffect, useRef } = await import('react')
  return {
    useFileChangedElsewhereBlock: (_path: string, onChange: () => void) => {
      const latest = useRef(onChange)
      latest.current = onChange
      useEffect(() => {
        const hear = () => latest.current()
        heard.add(hear)
        return () => { heard.delete(hear) }
      }, [])
    },
  }
})

const SEEDS = process.env.INK_SEEDS ? Array.from({ length: Number(process.env.INK_SEEDS) }, (_, n) => n + 1) : [1223, 7]
const STEPS = 200

/** mulberry32: the same steps each time. */
function randomFrom(seed: number) {
  let state = seed
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % below
  }
}

const stroke = (n: number): InkStroke => ({
  id: `s${n}`, anchorText: `line ${n % 3}`, anchorContext: `c${n % 3}`, type: 'freedraw', x: n, y: 0, width: 1, height: 1,
  points: [[0, 0], [1, 1]], pressures: [0.5, 0.5], simulatePressure: true, strokeColor: '#000', strokeWidth: 1, opacity: 100, createdAt: 1,
})

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { cleanup(); heard.clear(); resetVaultFSInstance(); vi.useRealTimers(); vi.restoreAllMocks() })

it.each(SEEDS)('no stroke and no word is lost or doubled, seed %i', async (seed) => {
  const random = randomFrom(seed)
  let path = 'notes/0.md'
  let count = 0
  const words = ['first']
  const kept = new Set<string>()
  const rubbedOut = new Set<string>()
  const vault = createMemoryVaultFsBlock({ [path]: '---\ntitle: "Poem"\n---\nfirst\n' })
  const { read, write } = vault.fs
  const slow = () => new Promise(resolve => setTimeout(resolve, random(40)))
  // A slow disk, so that one is still busy when the next begins
  vault.fs.read = async (at) => { const text = await read(at); await slow(); return text }
  vault.fs.write = async (at, text, { expected } = {}) => {
    await slow()
    if (typeof expected === 'string' && vault.files.get(at) !== expected) throw new VaultFileChangedError(at, !vault.files.has(at))
    await write(at, text)
    if (random(4) > 0) setTimeout(() => heard.forEach(hear => hear()), random(300))
  }
  setVaultFSInstance(vault.fs)

  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const open = () => { const at = path; return renderHook(() => useRuledNotebookFileBlock(at)) }
  const windows = [open(), open()]
  await wait(1000)

  /** Something that is not the app, all at once. */
  const elsewhere = (edit: (text: string) => string) => {
    const text = edit(vault.files.get(path)!)
    void write(path, text)
    if (random(3) > 0) setTimeout(() => heard.forEach(hear => hear()), random(300))
  }
  const newWord = () => { const word = `word${count += 1}x`; words.push(word); return word }
  /** Nobody draws on a page that is not there yet. */
  const onPage = async () => {
    const at = windows[random(2)]
    while (at.result.current.loading) await wait(20)
    return at
  }
  const actions: Record<string, () => unknown> = {
    draw: async () => {
      const at = await onPage()
      const next = stroke(count += 1)
      kept.add(next.id)
      act(() => at.result.current.changeStrokes(all => [...all, next]))
    },
    rubOut: () => {
      const { strokes, changeStrokes } = windows[random(2)].result.current
      if (strokes.length === 0) return
      const { id } = strokes[random(strokes.length)]
      kept.delete(id)
      rubbedOut.add(id)
      act(() => changeStrokes(all => all.filter(each => each.id !== id)))
    },
    wordBefore: () => elsewhere(text => text.replace('---\nfirst', () => `---\nfirst\n${newWord()}`)),
    wordBetween: () => elsewhere(text => text.replace(/\n```\n(?=[\s\S]*```ink)/, () => `\n\`\`\`\n${newWord()}\n`)),
    wordAfter: () => elsewhere(text => `${text}${newWord()}\n`),
    // An older app, that knows only the last block
    inkAfter: () => elsewhere((text) => {
      const next = stroke(count += 1)
      kept.add(next.id)
      return `${text}${newWord()}\n\n${joinInkFencedBlock('', [next])}`
    }),
    sitting: async () => { const at = await onPage(); const word = newWord(); act(() => { void at.result.current.change(text => (text.includes(word) ? text : text.replace('title:', `${word}: 1\ntitle:`))) }) },
    rename: async () => {
      const from = path
      // Half of the time it is the other window that renames: this one is only told
      if (random(2)) { const saved = saveOpenFilesBlock(from); await wait(500); await saved }
      const to = `notes/${count += 1}.md`
      await act(async () => {
        await write(to, vault.files.get(from)!)
        vault.files.delete(from)
        path = to
        tellFileMovedBlock(from, to)
      })
      windows.forEach((view, n) => { view.unmount(); windows[n] = open() })
    },
  }
  const names = ['draw', 'draw', 'draw', 'draw', 'rubOut', 'rubOut', ...Object.keys(actions)]

  for (let step = 1; step <= STEPS; step += 1) {
    const done: string[] = []
    for (let n = random(4); n >= 0; n -= 1) {
      const name = names[random(names.length)]
      done.push(name)
      await actions[name]()
      await wait([0, 20, 610, 900][random(4)])
    }
    await wait(3000)
    const text = vault.files.get(path)!
    const { body, strokes } = splitInkFencedBlock(text)
    const at = `step ${step}: ${done.join(', ')}`
    expect(strokes.map(({ id, x }) => `${id} ${x}`).sort(), at).toEqual([...kept].map(id => `${id} ${id.slice(1)}`).sort())
    expect([...kept].filter(id => text.split(`"id":"${id}"`).length !== 2), at).toEqual([])
    expect(words.filter(word => body.split(word).length !== 2), at).toEqual([])
    expect([...vault.files.keys()].filter(each => each.startsWith('notes/')), at).toEqual([path])
  }
  expect(rubbedOut.size).toBeGreaterThan(20)
}, 60_000)
