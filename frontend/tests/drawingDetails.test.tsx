// @vitest-environment jsdom
// A drawing's details (SECURITY.md, "A drawing's details"): what the app accepts from the page, and what it refuses.
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { DRAWING_DETAILS_LIMITS_BLOCK, drawingDetailLinkBlock, parseDrawingDetailsBlock } from '@/services/lego_blocks/units/drawingDetailsBlock'
import { drawingCommandScriptBlock, parseDrawingReportBlock } from '@/services/lego_blocks/units/drawingHandshakeBlock'
import { drawingMarkdownBlock } from '@/services/lego_blocks/units/drawingKitDetailsBlock'
import MarkdownTextBlock from '@/components/lego_blocks/units/ui/MarkdownTextBlock'

const good = { things: [{ id: 'heart', title: 'The heart', text: 'It **pumps**.' }], sections: [{ title: 'Words', text: '| plain | standard |\n|---|---|\n| spool | nucleosome |' }] }
const report = (extra: object) => JSON.stringify({ now: 1, moments: ['One', 'Two'], ...extra })

describe('what the app accepts', () => {
  it('keeps details given as data, and the thing tapped if it is one of them', () => {
    const r = parseDrawingReportBlock(report({ steps: ['Step one, see [step 2](#step=2).', ''], details: good, shown: 'heart' }))!
    expect(r.details!.things[0]).toEqual(good.things[0])
    expect(r.details!.steps).toEqual(['Step one, see [step 2](#step=2).', ''])
    expect(r.shown).toBe('heart')
    expect(parseDrawingReportBlock(report({ details: good, shown: 'lungs' }))!.shown).toBe('')
  })

  it('drops the details whole, and only them, when anything is over a limit or not as allowed', () => {
    const big = 'x'.repeat(DRAWING_DETAILS_LIMITS_BLOCK.text + 1)
    for (const details of [
      { things: [{ id: 'heart', title: 'T', text: big }] },
      { sections: Array.from({ length: DRAWING_DETAILS_LIMITS_BLOCK.sections + 1 }, () => ({ title: 't', text: 'x' })) },
      { things: [{ id: 'a b', title: 'T', text: 'x' }] },
      { things: [{ id: 'javascript:alert(1)', title: 'T', text: 'x' }] },
      { things: [{ id: 'a', title: 'T', text: 'x' }, { id: 'a', title: 'U', text: 'y' }] },
      { sections: [{ title: 'T', text: 7 }] },
      { sections: Array.from({ length: 30 }, () => ({ title: 't', text: 'x'.repeat(7000) })) },
    ]) {
      const r = parseDrawingReportBlock(report({ details }))!
      expect(r.moments).toEqual(['One', 'Two'])
      expect(r.details).toBeNull()
    }
    expect(parseDrawingDetailsBlock({ steps: [big] })).toBeNull()
  })

  it('moves the drawing only to a step it has, and shows only a thing it named', () => {
    const d = { steps: 2, things: [{ id: 'heart' }] }
    expect(drawingDetailLinkBlock('#step=2', d)).toEqual({ kind: 'step', step: 2 })
    expect(drawingDetailLinkBlock('#thing=heart', d)).toEqual({ kind: 'thing', id: 'heart' })
    for (const forged of ['#step=3', '#step=0', '#step=2&x=1', '#step=1e1', '#thing=lungs', '#thing=heart&x', 'javascript:alert(1)', 'https://example.org/', 'step=2', '../x.html#step=1', undefined]) {
      expect(drawingDetailLinkBlock(forged, d)).toBeNull()
    }
  })

  it('sends the page a thing to point at only by a checked name', () => {
    expect(drawingCommandScriptBlock({ point: 'heart', host: true })).toContain('d.show?.("heart")')
    expect(drawingCommandScriptBlock({ point: "x');alert(1);('" })).toBeNull()
  })
})

describe('the text, drawn by the app', () => {
  const linkFor = (onStep: (n: number) => void) => (href: string | undefined) => {
    const l = drawingDetailLinkBlock(href, { steps: 2, things: [] })
    return l?.kind === 'step' ? { onClick: () => onStep(l.step) } : null
  }
  it('draws no HTML, no script, no picture, and no outside link', () => {
    const onStep = vi.fn()
    const { container, getByRole } = render(<MarkdownTextBlock linkFor={linkFor(onStep)} text={'<script>window.x=1</script><b onclick="x()">bold</b> <img src="https://e.org/a.png" onerror="x()">\n\n![a picture](https://e.org/b.png) [out](https://e.org/) [run](javascript:alert(1)) [forged](#step=9) [go](#step=2)'} />)
    expect(container.querySelector('script, img, b, a, iframe')).toBeNull()
    expect(container.textContent).toContain('a picture')
    expect(container.textContent).toContain('out run forged go')
    expect(container.querySelectorAll('button')).toHaveLength(1)
    fireEvent.click(getByRole('button', { name: 'go' }))
    expect(onStep).toHaveBeenCalledWith(2)
  })
})

describe('the text, drawn by the kit in the page', () => {
  it('builds elements from words only: HTML stays words, and only the drawing\'s own links work', () => {
    const go = vi.fn()
    const link = (href: string) => (href === '#step=2' ? { click: () => go(2) } : null)
    const box = document.createElement('div')
    box.append(drawingMarkdownBlock('<img src=x onerror="window.y=1"> **bold** [run](javascript:alert(1)) [out](https://e.org/) [go](#step=2)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- one\n- two', link))
    expect(box.querySelector('img, script')).toBeNull()
    expect(box.textContent).toContain('<img src=x onerror="window.y=1">')
    expect(box.querySelectorAll('a')).toHaveLength(1)
    expect(box.querySelector('strong')!.textContent).toBe('bold')
    expect(box.querySelectorAll('td')).toHaveLength(2)
    expect(box.querySelectorAll('li')).toHaveLength(2)
    box.querySelector('a')!.click()
    expect(go).toHaveBeenCalledWith(2)
  })
})
