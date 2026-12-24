// @vitest-environment jsdom
// Turning the pages of a ruled notebook, its contents, and the ink on its pages.
import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { useNotebookInkBlock } from '@/components/lego_blocks/hooks/shared/useNotebookInkBlock'
import { usePageTurnBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookPagesBlock'
import { inkColorWithOpacityBlock, type InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { paginateBlocksByHeightBlock, ruledNotebookContentsBlock, splitMarkdownIntoBlocksBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

const BLOCKS = splitMarkdownIntoBlocksBlock('# Ferns\n\nThey like shade.\n\n## Water\n\nOnce a week.\n\n# Moss #\n\nLeave it.')
const cut = (budget: number) => paginateBlocksByHeightBlock(BLOCKS, BLOCKS.map(() => 10), budget)

it('lists the headings with their page and number', () => {
  const contents = ruledNotebookContentsBlock(cut(20))
  expect(contents.map(({ title, level, pageIndex }) => [title, level, pageIndex])).toEqual([['Ferns', 1, 0], ['Water', 2, 1], ['Moss', 1, 2]])
  expect(new Set(contents.map(({ label }) => label)).size).toBe(3)
})

it('turns a sheet over its spine, slides to the next sheet, and stops at both ends', () => {
  const { result, rerender } = renderHook(({ path }) => usePageTurnBlock(path, 3), { initialProps: { path: 'a.md' } })
  const seen: unknown[] = []
  const turn = (direction: 'forward' | 'backward') => {
    act(() => result.current.turn(direction))
    seen.push([result.current.pageIndex, result.current.turning?.kind])
  }
  turn('forward'); turn('forward'); turn('backward'); turn('backward')
  expect(seen).toEqual([[1, 'page-over'], [2, 'page-slide'], [1, 'page-slide'], [0, 'page-over']])
  act(() => result.current.goTo(2))
  expect(result.current.turning).toBeNull()
  turn('forward')
  expect(seen[4]).toEqual([2, undefined])
  rerender({ path: 'b.md' })
  expect(result.current.pageIndex).toBe(0)
})

it('keeps a stroke with its words when the pages are cut differently', () => {
  const pen = { strokeColor: '#ff0000', strokeWidth: 3, opacity: 50, pressureSensitive: true }
  const { result, rerender } = renderHook(({ budget }) => {
    const [strokes, setStrokes] = useState<InkStroke[]>([])
    return useNotebookInkBlock({ blocks: BLOCKS, pages: cut(budget), strokes, changeStrokes: setStrokes, tool: 'pen', pen })
  }, { initialProps: { budget: 20 } })
  act(() => result.current(1).onStrokeCommit({ blockIndex: 1, blockRect: { left: 0, top: 0, width: 9, height: 9 }, x: 0, y: 0, width: 1, height: 1, points: [[0, 0], [1, 1]], pressures: [], simulatePressure: true }))
  const [drawn] = result.current(1).pageStrokes
  expect(drawn).toMatchObject({ pageBlockIndex: 1, stroke: { strokeColor: 'rgba(255, 0, 0, 0.5)', strokeWidth: 3 } })
  expect(result.current(0).pageStrokes).toEqual([])
  rerender({ budget: 40 })
  expect(result.current(0).pageStrokes.map(({ pageBlockIndex }) => pageBlockIndex)).toEqual([3])
  act(() => result.current(0).onStrokesErase([drawn.stroke.id]))
  expect(result.current(0).pageStrokes).toEqual([])
})

it('leaves a colour it cannot read as it is', () => {
  expect(inkColorWithOpacityBlock('#112233', 100)).toBe('#112233')
  expect(inkColorWithOpacityBlock('red', 40)).toBe('red')
})
