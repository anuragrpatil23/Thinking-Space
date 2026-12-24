import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { drawLabelsBlock } from '@/components/lego_blocks/units/vaultGraphLabelsBlock'
import { vaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

// The browser keeps some 0.8 MB for each size of the system font it is asked for (docs/reference/blocks/weak-computers.md).

it('text in a scaled drawing keeps the size the drawing gives it', () => {
  expect(readFileSync(join(__dirname, '..', 'src', 'styles', 'base.css'), 'utf8')).toMatch(/svg text \{\s*text-rendering: geometricPrecision;/)
})

it('the graph names its notes in the same fonts at every zoom, where and as large as they stood', () => {
  const fonts = new Set<string>()
  const drawn: Array<{ text: string; x: number; y: number; size: number }> = []
  for (const scale of [1.7, 2.13, 2.9, 4.4]) {
    let at = { x: 0, y: 0, k: scale }
    const ctx = {
      set font(value: string) { fonts.add(value); this.size = parseFloat(value) }, size: 0, letterSpacing: '0px',
      measureText(text: string) { return { width: text.length * 6 } },
      save: vi.fn(), restore() { at = { x: 0, y: 0, k: scale } },
      translate(x: number, y: number) { at = { ...at, x, y } }, scale(k: number) { at = { ...at, k: at.k * k } },
      strokeText: vi.fn(), fillText(text: string, x: number, y: number) { drawn.push({ text, x: at.x + x, y: at.y + y, size: this.size * at.k }) },
    } as unknown as CanvasRenderingContext2D
    const nodes = [{ id: 'a', title: 'A note', degree: 5, x: 10, y: 20, birthMs: 0, project: 'p' }] as unknown as VaultGraphNode[]
    const view = vaultGraphViewBlock({ scrubMs: 1, hidden: new Set(), colors: new Map(), isDark: false, playing: false, flashWindowMs: 0, emphasis: { mode: 'none' } })
    drawLabelsBlock({ ctx, view, scale, nodes, from: { x: -100, y: -100 }, to: { x: 100, y: 100 } }, [])
  }
  expect(fonts.size).toBe(1)
  expect(drawn).toHaveLength(4)
  for (const one of drawn) {
    expect(one).toMatchObject({ text: 'A note', x: 10 })
    expect(one.size).toBeCloseTo(11)
    expect(one.y).toBeGreaterThan(20)
  }
})
