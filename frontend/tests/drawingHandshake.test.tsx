// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  drawingCommandScriptBlock, drawingStartHashBlock, pageSpeaksDrawingBlock, parseDrawingReportBlock, parseDrawingStepPointerBlock, withDrawingFrameBridgeBlock,
} from '@/services/lego_blocks/units/drawingHandshakeBlock'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...(await real<object>()), isElectron: () => false }))
vi.mock('@/components/lego_blocks/units/UIThemeBlock', () => ({ useUIThemeBlock: () => ({ resolvedColorMode: 'light' }) }))
URL.createObjectURL = () => 'blob:page'
URL.revokeObjectURL = () => {}
const { default: LiveHtmlPageBlock } = await import('@/components/lego_blocks/integrations/LiveHtmlPageBlock')

describe('what a drawing may say', () => {
  it('keeps a step and short names, as text', () => {
    expect(parseDrawingReportBlock(JSON.stringify({ now: 2, moments: ['a', 'b\u0007c'] }))).toEqual({ now: 2, moments: ['a', 'b c'] })
    expect(parseDrawingReportBlock(JSON.stringify({ now: 1, moments: ['x'.repeat(500)] }))!.moments[0]).toHaveLength(80)
  })
  it('drops anything else whole', () => {
    for (const bad of [
      { now: 3, moments: ['a'] }, { now: -1, moments: [] }, { now: 1.5, moments: ['a', 'b'] }, { now: 1, moments: [{ name: 'a' }] },
      { now: 1, moments: Array(201).fill('a') }, ['a'], null,
    ]) expect(parseDrawingReportBlock(JSON.stringify(bad))).toBeNull()
    expect(parseDrawingReportBlock('x'.repeat(40000))).toBeNull()
    expect(parseDrawingReportBlock({ now: 1, moments: ['a'] })).toBeNull()
    expect(parseDrawingReportBlock('{nope')).toBeNull()
  })
  it('is sent only a theme from the list and a whole step', () => {
    expect(drawingCommandScriptBlock({ theme: 'dark', step: 3 })).toContain('d.setTheme?.("dark")')
    expect(drawingCommandScriptBlock({ theme: 'x" + alert(1) + "' as 'dark', step: 1.5 })).toBeNull()
    expect(drawingCommandScriptBlock({ step: 4 })).toContain('d.go?.(4)')
    expect(drawingStartHashBlock({ step: 3, theme: 'dark' })).toBe('#step=3&theme=dark')
    expect(drawingStartHashBlock({ step: 0 })).toBe('')
  })
  it('knows a page that speaks, and a pointer to a step of one', () => {
    expect(pageSpeaksDrawingBlock('<script>const d = kit.drawing({ THREE })</script>')).toBe(true)
    expect(pageSpeaksDrawingBlock('<p>no drawing here</p>')).toBe(false)
    expect(parseDrawingStepPointerBlock('[[from-gene-to-protein-3d.html#step-12]]')).toEqual({ page: 'from-gene-to-protein-3d.html', step: 12 })
    expect(parseDrawingStepPointerBlock('see [[a.html#step-2]]')).toBeNull()
    expect(withDrawingFrameBridgeBlock('<body>x</body>')).toMatch(/<script>[\s\S]*<\/script><\/body>$/)
  })
})

describe('the live page in a sandboxed frame', () => {
  it('gives a speaking page the app theme as it changes, and hears only its own frame', () => {
    const told = vi.fn()
    const page = '<script>window.drawing = {}</script>'
    const { container, rerender } = render(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'light', step: 2, onMoment: told }} />)
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-forms allow-popups')
    expect(frame.getAttribute('src')).toMatch(/#step=2&theme=light$/)
    const post = vi.spyOn(frame.contentWindow!, 'postMessage')
    rerender(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'dark', step: 2, onMoment: told }} />)
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ tag: 'thinking-space-drawing', theme: 'dark' }), '*')
    const report = JSON.stringify({ now: 1, moments: ['a'] })
    act(() => { dispatchEvent(new MessageEvent('message', { data: { tag: 'thinking-space-drawing', report }, source: window })) })
    expect(told).not.toHaveBeenCalled()
    act(() => { dispatchEvent(new MessageEvent('message', { data: { tag: 'thinking-space-drawing', report }, source: frame.contentWindow })) })
    expect(told).toHaveBeenCalledWith({ now: 1, moments: ['a'] })
  })
  it('leaves a page that does not speak exactly as before', () => {
    const { container } = render(<LiveHtmlPageBlock html="<p>plain</p>" title="t" drawing={{ theme: 'dark', step: 3 }} />)
    expect(container.querySelector('iframe')!.getAttribute('src')).not.toContain('#')
  })
})
