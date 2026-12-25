import { expect, it } from 'vitest'
// @ts-expect-error -- a plain script, with no types of its own
import { countHeavy, findHeavyCode } from '../scripts/heavy-code.mjs'
// @ts-expect-error -- a plain script, with no types of its own
import { checkTabBlock } from '../scripts/personal-tabs-check.mjs'

const kinds = (text: string): string[] => (findHeavyCode(text) as Array<{ what: string }>).map(one => one.what)

it.each([
  ['ctx.font = `600 ${11 / scale}px system-ui`', 'text sized by the zoom'],
  ['const fontSize = (big ? 12 : 11) / view.zoom', 'text sized by the zoom'],
  ['<span className="truncate transition-[font-size,letter-spacing] duration-300" />', 'an animated text size'],
  ["const style = { transition: 'font-size 200ms ease' }", 'an animated text size'],
  ["el.style.transform = `translate3d(${x}px, 0, 0)`", 'a layer that may stay for good'],
  ['<div className="bg-card/80 backdrop-blur-sm" />', 'glass'],
  ['<i className="animate-pulse" />', 'motion without an end'],
  ['const kept = new Map<string, Row[]>()\nexport const keep = (id: string, rows: Row[]) => kept.set(id, rows)', 'a cache without an end'],
])('finds %s', (text, what) => { expect(kinds(text)).toEqual([what]) })

it.each([
  'ctx.font = `600 11px system-ui`\nctx.scale(1 / scale, 1 / scale)',
  "el.style.transform = `translate(${x}px, 0)`",
  '<span className="text-title transition-[height] duration-300" />',
  '// never translate3d(0, 0, 0), backdrop-blur or an infinite animation here',
  'const kept = new Map<string, number>()\nkept.set(id, 1)\nif (kept.size > 9) kept.delete(first)',
  "const LABELS = new Map([['a', 'A']])",
  'function draw() {\n  const seen = new Map<string, number>()\n  seen.set(id, 1)\n}',
])('leaves alone %s', (text) => { expect(kinds(text)).toEqual([]) })

it('counts each kind for each file', () => {
  expect(countHeavy([{ file: 'a.tsx', what: 'glass' }, { file: 'a.tsx', what: 'glass' }, { file: 'b.ts', what: 'a cache without an end' }]))
    .toEqual({ 'a.tsx': { glass: 2 }, 'b.ts': { 'a cache without an end': 1 } })
})

it('a personal tab may have none, unless it says why', () => {
  const found = (line: string) => (checkTabBlock('plants', {
    'tab.tsx': "import { BookOpen } from 'lucide-react'\nimport { definePersonalTabBlock } from '@/kit/UIKit'\nexport default definePersonalTabBlock({ id: 'plants', label: 'Plants', icon: BookOpen, load: () => import('./PlantsTabOrch') })\n",
    'useKeptBlock.ts': `${line}\nexport const keep = (id: string) => kept.set(id, 1)\n`,
    'PlantsTabOrch.tsx': "import { TabWorkspaceBlock } from '@/kit/UIKit'\nexport default function PlantsTabOrch() {\n  return <TabWorkspaceBlock tab=\"plants\" title=\"Plants\">hello</TabWorkspaceBlock>\n}\n",
  }).problems as Array<{ file: string; what: string; instead: string }>).filter(one => one.file === 'useKeptBlock.ts')
  expect(found('const kept = new Map<string, number>()')).toMatchObject([{ what: 'a cache without an end', instead: expect.stringContaining('defineTabReadCacheBlock') }])
  expect(found('const kept = new Map<string, number>() // kit-exception: one number for each of the three kinds')).toEqual([])
})
