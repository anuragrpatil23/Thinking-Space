// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import MoonSceneBlock from '@/components/lego_blocks/units/MoonSceneBlock'

vi.mock('@/components/lego_blocks/hooks/shared/useTimeOfDayBlock', async original => ({ ...await original<object>(), useTimeOfDayBlock: () => 'day' }))
vi.mock('@/components/lego_blocks/hooks/shared/useMoonSceneMessagesBlock', () => ({ useMoonSceneMessagesBlock: () => ({}) }))

// A rounded, blended, blurred or fading GROUP is drawn into a picture of its own for everything that
// moves in it, and the graphics process then holds some 200 MB more (docs/reference/blocks/weak-computers.md).
// One is enough to cost all of it, so each that was there is held here.

const read = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8')
const css = read('themes/page-corners.css')

it('a page is clipped round unless the frame knows that it comes out round without', () => {
  const unclipped = css.match(/[^{}]*> \.ltm-shell-content-stage \{\s*border-radius: 0;/g) ?? []
  expect(unclipped).toHaveLength(1)
  expect(unclipped[0]).toContain("[data-ltm-page-rounds='itself']")
  expect(unclipped[0]).toContain("[data-ltm-page-rounds='right']:not(:first-child)")
})

it('the canvas rounds its own ground, and its glows are gone while none shows', () => {
  const canvas = read('components/orchestrators/CanvasSurfaceOrch.tsx')
  expect(canvas).toMatch(/borderRadius: PAGE_CORNERS, background: theme\.outerBg/)
  expect(canvas).toMatch(/\[data-canvas-edge\] \{[^}]*display: none;/)
  expect(read('components/lego_blocks/units/ZoomIndicatorBlock.tsx')).not.toMatch(/backdropFilter/i)
})

it('nothing in the resting moon scene fades as a group around parts that move by themselves', () => {
  const { container } = render(<MoonSceneBlock x={0} y={0} />)
  const fading = [...container.querySelectorAll<HTMLElement>('[style*="animation"]')].filter(el => /think-bubble|think-dot|sign-pulse|blink/.test(el.style.animation))
  expect(fading.length).toBeGreaterThan(4)
  for (const el of fading) expect(el.querySelector('[style*="animation"]'), el.style.animation).toBeNull()
})
