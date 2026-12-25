import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { CHART_KINDS_BLOCK, GRAPH_NODE_BLOCK, chartPartsBlock, colourChannelsBlock, darkInkReadsBetterBlock, graphColoursBlock, rgbBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { setCachedProjectKeysBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { LOOKS, contrast, shown, themeSurfaces } from './themeColours'

// The charts' colours are not a theme's, so every theme's page has to carry them.

// Sixty projects at once take all sixty places in the palette.
const NAMES = Array.from({ length: 60 }, (_, i) => `project-${i}`)
setCachedProjectKeysBlock(NAMES)
const PROJECTS = [...NAMES, '[noise]', '<unknown>']

describe.each(LOOKS)('charts and the graph on $theme, dark: $dark', ({ theme, dark }) => {
  const grounds = ['background', 'card', 'sheet', 'paper'].flatMap(name => themeSurfaces(theme, dark, name))
  const least = (colour: string) => Math.min(...grounds.map(ground => contrast(shown(colour, ground), ground)))
  const graph = graphColoursBlock(dark)
  const parts = chartPartsBlock(dark)

  it('words read: 4.5:1', () => {
    expect(grounds.length).toBeGreaterThan(2)
    const words = { axis: parts.axis, label: parts.label, 'note name': graph.label, 'focused name': graph.labelFocus, region: graph.labelRegion, 'replay date': rgbBlock(graph.picked) }
    expect(Object.entries(words).filter(([, colour]) => least(colour) < 4.5).map(([name, colour]) => `${name}: ${least(colour).toFixed(2)}`)).toEqual([])
  })

  it('a quiet scientific chart has the same grey for its words', () => {
    const quiet = readFileSync(resolve('src/themes/science.css'), 'utf-8').split('\n').find(line => line.startsWith(`${dark ? '.dark ' : ''}.ltm-science[data-quiet]:not`))
    expect(colourChannelsBlock(/--science-number: (rgb\([^)]*\))/.exec(quiet ?? '')?.[1] ?? '')).toEqual(colourChannelsBlock(parts.axis))
  })

  it("the graph's marks show: 3:1", () => {
    const marks = { 'a note': GRAPH_NODE_BLOCK, picked: rgbBlock(graph.picked), neighbour: rgbBlock(graph.neighbour), hover: rgbBlock(graph.hover), born: rgbBlock(graph.born) }
    expect(Object.entries(marks).filter(([, colour]) => least(colour) < 3).map(([name, colour]) => `${name}: ${least(colour).toFixed(2)}`)).toEqual([])
  })

  // By day the projects' and kinds' hues are pale: the lowest is 1.16:1 (on Moon's page), as
  // measured 2026-12-22. They
  // are the colours a person knows their projects by, so darker ones are Anurag's call. Until
  // then this keeps them from getting paler; at night they must show like any mark.
  it("a project's and a kind's colour shows: 3:1 at night, no paler than today by day", () => {
    const kinds = Object.values(CHART_KINDS_BLOCK).map(kind => rgbBlock(dark ? kind.dark : kind.light))
    const series = [...new Set(PROJECTS.map(name => getProjectColor(name, dark).stroke))]
    expect(series.length).toBeGreaterThan(55)
    expect([...series, ...kinds].filter(colour => least(colour) < (dark ? 3 : 1.16)).map(colour => `${colour}: ${least(colour).toFixed(2)}`)).toEqual([])
  })
})

it('the charts and the graph write no colour of their own', () => {
  const files = ['units/VaultGraphCanvasBlock.tsx', 'units/VaultGraphNoteCardBlock.tsx', 'units/vaultGraphPaintBlock.ts', 'units/vaultGraphGlowBlock.ts', 'units/vaultGraphLabelsBlock.ts', 'units/AiActivityHeatmapBlock.tsx', 'units/AiActivityHeatmapDayBlock.tsx', 'units/AiActivityHeatmapReadoutBlock.tsx', 'units/WorkMixRingsBlock.tsx', 'units/AiActivityPeriodGraphBlock.tsx', 'units/AiActivityPeriodTableBlock.tsx', 'units/AiPlanUsageChartBlock.tsx', 'units/AiActivityTrendChartBlock.tsx', 'units/AiActivityDayTimelineBlock.tsx', 'integrations/AiActivityHomeTileBlock.tsx']
  const found = files.flatMap(file => [...readFileSync(resolve(__dirname, '../src/components/lego_blocks', file), 'utf8').matchAll(/(?:rgba?\(\s*\d|['"]#[\da-f]{3,8}['"]).*/gi)]
    .filter(match => !/^rgba?\(255,255,255/.test(match[0])) // the light on a region, not a colour
    .map(match => `${file}: ${match[0].slice(0, 60)}`))
  expect(found).toEqual([])
})

describe('a number on a day of the heatmap', () => {
  it('takes the ink that reads on the day as it is drawn, whatever its project and however busy', () => {
    for (const dark of [false, true]) for (const name of PROJECTS) for (const alpha of [0.2, 0.4, 0.6, 0.8, 1]) {
      const page = dark ? 24 : 250
      const colour = colourChannelsBlock(getProjectColor(name, dark).stroke)
      const drawn = colour.map(channel => channel * alpha + page * (1 - alpha)) as [number, number, number]
      const ink: [number, number, number] = darkInkReadsBetterBlock(colour, alpha, dark) ? [0, 0, 0] : [255, 255, 255]
      expect(contrast(ink, drawn), `${name} at ${alpha}, dark: ${dark}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
