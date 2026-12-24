// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { InspectorPanelBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'
import CanvasGridBlock from '@/components/lego_blocks/units/CanvasGridBlock'
import MoonSceneBlock from '@/components/lego_blocks/units/MoonSceneBlock'

vi.mock('@/components/lego_blocks/hooks/shared/useTimeOfDayBlock', async original => ({ ...await original<object>(), useTimeOfDayBlock: () => 'day' }))
vi.mock('@/components/lego_blocks/hooks/shared/useMoonSceneMessagesBlock', () => ({ useMoonSceneMessagesBlock: () => ({}) }))

// A rounded, blended, blurred or fading GROUP is drawn into a picture of its own for everything that
// moves in it, and the graphics process then holds some 200 MB more (docs/reference/blocks/weak-computers.md).
// One is enough to cost all of it, so each that was there is held here.

const read = (path: string) => readFileSync(join(__dirname, '..', 'src', path), 'utf8')
const css = read('themes/page-corners.css')

it('no page is cut round, whatever it is; only with the rail hidden', () => {
  const uncut = css.match(/[^{}]*> \.ltm-shell-content-stage \{\s*border-radius: 0;/g) ?? []
  expect(uncut).toHaveLength(1)
  expect(uncut[0]).toContain(".ltm-shell-page-ground:is([data-ltm-page-rounds='itself'], :not(:first-child))")
  expect(read('pages/AppRoutesBlock.tsx'), 'a list of pages would leave a new tab out').toContain("const rounds = pathname === '/' && homeIsCanvas ? 'itself' : 'right'")
})

it('what a tab is drawn in paints its ground on a box that neither clips nor scrolls', () => {
  const Shell = () => <WorkspaceShellBlock shell={{ phoneListMode: false, phoneDetailMode: false, collapsed: false } as never} sidebar="names">words</WorkspaceShellBlock>
  const { container } = render(<Shell />)
  const pane = container.querySelector('[data-workspace-pane]')!
  const paper = pane.parentElement!
  expect(paper.getAttribute('data-ltm-corner-paper')).toBe('page')
  expect(paper.className).toContain('bg-ground')
  expect(paper.className).not.toMatch(/overflow/)
  expect(pane.className).toContain('overflow-auto')
  expect(pane.className, 'a colour here is a square corner').not.toMatch(/\bbg-/)
})

it('beside an inspector the corners are the inspector\'s', () => {
  const { container } = render(<WorkspaceShellBlock shell={{ phoneListMode: false, phoneDetailMode: false, collapsed: false } as never} sidebar="names" inspector={<InspectorPanelBlock title="A box" onClose={() => {}} />}>words</WorkspaceShellBlock>)
  expect(container.querySelector('[data-workspace-pane]')!.parentElement!.getAttribute('data-ltm-corner-paper')).toBe('none')
  expect(container.querySelector('aside[aria-label="A box"]')!.getAttribute('data-ltm-corner-paper')).toBe('page')
  expect(css).toMatch(/\[data-ltm-corner-paper='none'\], \[data-ltm-sheet\] \{ --ltm-page-corners: 0; --ltm-page-corner: 0; \}/)
})

it('every mark has its rule, and what reaches a corner by itself has its mark', () => {
  const marks = { 'components/lego_blocks/units/ui/PageBarBlock.tsx': 'bar', 'components/orchestrators/HomeSectionPageOrch.tsx': 'page', 'components/lego_blocks/units/ui/WorkspacePaneFillBlock.tsx': 'page', 'components/lego_blocks/integrations/DocumentPaneFrameBlock.tsx': 'note', 'components/orchestrators/NewNoteOrch.tsx': 'editor' }
  for (const [file, mark] of Object.entries(marks)) expect(read(file), file).toMatch(new RegExp(`data-ltm-corner-paper=[^>\\n]*${mark}['"]`))
  expect([...new Set([...css.matchAll(/\[data-ltm-corner-paper='(\w+)'\]/g)].map(found => found[1]))].sort()).toEqual(['bar', 'editor', 'none', 'note', 'page'])
  expect(css, 'a spacing class may change without anybody thinking of the corners').not.toMatch(/\.p[xytrbl]?-\d/)
})

it('nothing nearly solid is glass: the blur is not seen, and costs as much as the page', () => {
  const src = join(__dirname, '..', 'src')
  const found = (readdirSync(src, { recursive: true }) as string[]).filter(file => file.endsWith('.tsx')).flatMap(file =>
    readFileSync(join(src, file), 'utf8').split('\n').filter(line => /(?<![\w:-])bg-[a-z-]+\/9\d\b/.test(line) && /(?<![\w:-])backdrop-blur/.test(line)).map(() => file))
  expect(found).toEqual([])
})

it('nothing that floats over a reader, a note or the graph is glass', () => {
  for (const file of ['units/VaultGraphCanvasBlock', 'units/VaultGraphNoteCardBlock', 'units/PdfMarkSettingsBlock', 'units/NoteFindBarBlock', 'units/PdfPageScrubberBlock', 'units/ReaderBackChipBlock', 'integrations/ReaderDocumentRuntimeBlock', 'integrations/EpubDocumentBlock', 'integrations/EpubToolbarBlock', 'units/EpubBookFrameBlock', 'integrations/PdfDocumentBlock', 'integrations/PdfToolbarBlock', 'units/ReaderToolbarPartsBlock', 'integrations/MarkdownDocumentViewPaneBlock']) {
    expect(read(`components/lego_blocks/${file}.tsx`), file).not.toContain('backdrop-blur')
  }
  expect(read('components/orchestrators/VaultGraphOrch.tsx')).not.toContain('backdrop-blur')
})

it('the canvas rounds its own ground, and its glows are gone while none shows', () => {
  expect(read('components/lego_blocks/units/CanvasSkyBlock.tsx')).toMatch(/borderRadius: PAGE_CORNERS, background: theme\.outerBg/)
  expect(read('components/lego_blocks/units/CanvasEdgeGlowBlock.tsx')).toMatch(/\[data-canvas-edge\] \{[^}]*display: none;/)
  expect(read('components/lego_blocks/units/ui/ZoomCornerBlock.tsx')).not.toMatch(/backdrop-blur|backdropFilter/i)
})

it('nothing in the resting moon scene fades as a group around parts that move by themselves', () => {
  const { container } = render(<MoonSceneBlock x={0} y={0} />)
  const fading = [...container.querySelectorAll<HTMLElement>('[style*="animation"]')].filter(el => /think-bubble|think-dot|sign-pulse|blink/.test(el.style.animation))
  expect(fading.length).toBeGreaterThan(4)
  for (const el of fading) expect(el.querySelector('[style*="animation"]'), el.style.animation).toBeNull()
})

it('the canvas grid is not cut round: inside the window\'s own corners that is one group more', () => {
  const { container } = render(<CanvasGridBlock rect={{ left: 0, top: 0, width: 3000, height: 3000 }} />)
  const clip = container.firstElementChild as HTMLElement
  expect(clip.style.overflow).toBe('hidden')
  expect(clip.style.borderRadius).toBe('')
})

it('Home\'s board is a layer of its own only while it moves: a 3D transform would keep it one at rest', () => {
  const board = read('components/orchestrators/CanvasSurfaceOrch.tsx')
  expect(board).toContain('transform: `translate(${transform.x}px')
  expect(board).toContain("willChange: settling ? 'transform' : 'auto'")
})
