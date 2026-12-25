// @vitest-environment jsdom
import type ForceGraphClass from 'force-graph'
import { expect, it, vi } from 'vitest'
import { vaultGraphDrawingBlock } from '@/components/lego_blocks/units/vaultGraphDrawingBlock'
import { vaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import type { VaultGraphData } from '@/services/orchestrators/vaultGraphOrch'

// Behind another place the graph kept three canvases the size of the window: 10 MB of the page, 30 of the graphics process.

/** The library as far as this needs it: a size, whether its loop runs, and the size at which each loop began. */
function fakeGraph() {
  const now = { width: 0, height: 0, drawnAt: [] as number[][] }
  const graph: unknown = new Proxy({}, {
    get: (_, name) => (value?: unknown) => {
      if ((name === 'width' || name === 'height') && typeof value === 'number') now[name] = value
      if (name === 'resumeAnimation') now.drawnAt.push([now.width, now.height])
      if (name === 'graphData' && value === undefined) return { nodes: [] }
      return graph
    },
  })
  return { now, ForceGraph: function () { return graph } as unknown as typeof ForceGraphClass }
}

it('holds no picture while nobody sees it, and has its size again before it is drawn', () => {
  const { now, ForceGraph } = fakeGraph()
  const box = document.createElement('div')
  Object.defineProperties(box, { clientWidth: { value: 900 }, clientHeight: { value: 700 } })
  let seen = true
  const drawing = vaultGraphDrawingBlock({ ForceGraph, layout: vi.fn(() => ({ hold() {}, stop() {} })) as never }, box, {
    data: { nodes: [], links: [], minBirthMs: 0, maxBirthMs: 0 } as unknown as VaultGraphData,
    view: vaultGraphViewBlock({ scrubMs: 1, hidden: new Set(), colors: new Map(), isDark: false, playing: false, flashWindowMs: 0, emphasis: { mode: 'none' } }),
    places: new Map(), shown: () => seen, wanted: () => undefined, onHover() {}, onSelect() {}, onLeave() {}, onBackground() {},
  })
  expect([now.width, now.height]).toEqual([900, 700])
  seen = false
  drawing.setShown(false)
  expect([now.width, now.height]).toEqual([1, 1])
  drawing.fillBox()
  expect([now.width, now.height], 'the window made larger meanwhile').toEqual([1, 1])
  now.drawnAt = []
  seen = true
  drawing.setShown(true)
  expect(now.drawnAt).toEqual([[900, 700]])
  drawing.end()
})
