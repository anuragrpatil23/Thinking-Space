import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { LAYOUT_TICKS, settleVaultGraphBlock, type VaultGraphLayoutNode } from '@/services/lego_blocks/units/vaultGraphForcesBlock'

// The graph is laid out beside the page. On the page it blocked everything for seconds.

const asked: unknown[] = []
const workers: { onmessage?: (event: { data: unknown }) => void; onerror?: () => void; terminated: boolean }[] = []
vi.mock('@/services/lego_blocks/units/vaultGraphLayoutWorkerBlock?worker', () => ({
  default: class { terminated = false; constructor() { workers.push(this) } postMessage(ask: unknown) { asked.push(ask) } terminate() { this.terminated = true } },
}))
const { layoutVaultGraphBlock } = await import('@/services/lego_blocks/integrations/vaultGraphLayoutBlock')

const note = (id: string, more: Partial<VaultGraphLayoutNode> = {}): VaultGraphLayoutNode => ({ id, project: 'p', projectPrefix: 'p', degree: 1, ...more })
const notes = () => Array.from({ length: 60 }, (_, i) => note(`p/${i % 3}/n${i}.md`))
const links = Array.from({ length: 40 }, (_, i) => ({ source: `p/${i % 3}/n${i}.md`, target: `p/${(i + 7) % 3}/n${i + 7}.md` }))

it('the page hands the work to a worker, and lets it go when it is done', () => {
  const heard: boolean[] = []
  const given = notes()
  layoutVaultGraphBlock(given, links as never, (_places, settled) => heard.push(settled))
  expect(asked).toHaveLength(1)
  expect(given[0].x).toBeUndefined() // nothing was worked out here
  workers[0].onmessage!({ data: { places: new Float32Array(120), settled: false } })
  expect(workers[0].terminated).toBe(false)
  workers[0].onmessage!({ data: { places: new Float32Array(120), settled: true } })
  expect(workers[0].terminated).toBe(true)
  expect(heard).toEqual([false, true])
})

it('leaving the graph ends the worker', () => {
  layoutVaultGraphBlock(notes(), links as never, () => undefined).stop()
  expect(workers[workers.length - 1].terminated).toBe(true)
})

it('where a worker cannot run it is laid out on the page, in pieces', async () => {
  const last = await new Promise<Float32Array>((done) => {
    layoutVaultGraphBlock(notes(), links as never, (places, settled) => { if (settled) done(places) })
    workers[workers.length - 1].onerror!()
  })
  expect(last).toHaveLength(120)
  expect([...last].every(Number.isFinite)).toBe(true)
  expect(new Set(last).size).toBeGreaterThan(100)
})

it('hidden behind another place it waits, and goes on when it is shown', async () => {
  const heard: boolean[] = []
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 20)) // every round is a piece of its own
  const layout = layoutVaultGraphBlock(notes(), links as never, (_places, settled) => heard.push(settled))
  layout.hold(true)
  expect(asked[asked.length - 1]).toEqual({ hold: true }) // the worker is told
  workers[workers.length - 1].onerror!() // and so is the page, where no worker can run
  const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
  await wait(100)
  expect(heard).toEqual([])
  layout.hold(false)
  await vi.waitFor(() => expect(heard).toEqual([false, true]), 4000)
  clock.mockRestore()
})

it('a note that has its place keeps it, and the same notes always come out the same', () => {
  const settle = () => { const nodes = [note('p/a.md', { fx: 10, fy: 20 }), ...notes()]; const rounds = [...settleVaultGraphBlock({ nodes, links: links.map(link => ({ ...link })) })].length; return { nodes, rounds } }
  const { nodes, rounds } = settle()
  expect(rounds).toBe(LAYOUT_TICKS)
  expect([nodes[0].x, nodes[0].y]).toEqual([10, 20])
  expect(settle().nodes.map(({ x }) => x)).toEqual(nodes.map(({ x }) => x))
})

it('the canvas itself runs no round of the layout', () => {
  const canvas = readFileSync(resolve(__dirname, '../src/components/lego_blocks/units/vaultGraphDrawingBlock.ts'), 'utf8')
  expect(canvas).toContain('.warmupTicks(0)')
  expect(canvas).toContain('.cooldownTicks(0)')
  expect(canvas).not.toMatch(/d3Force|d3-force/)
})
