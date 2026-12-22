// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import LightMarkdownTextBlock from '@/components/lego_blocks/units/LightMarkdownTextBlock'

afterEach(cleanup)
const draw = (text: string, tone?: 'emphasis' | 'inherit') => render(<LightMarkdownTextBlock text={text} tone={tone} />).container.firstElementChild!

describe('LightMarkdownTextBlock', () => {
  it('draws bold, italic, struck and code without their marks', () => {
    const box = draw('Ask about **Tuesday**, *soon*, _maybe_, ~~done~~ and `x`')
    expect(box.querySelector('strong')?.textContent).toBe('Tuesday')
    expect([...box.querySelectorAll('em')].map(e => e.textContent)).toEqual(['soon', 'maybe'])
    expect(box.querySelector('s')?.textContent).toBe('done')
    expect(box.querySelector('code')?.textContent).toBe('x')
    expect(box.textContent).toBe('Ask about Tuesday, soon, maybe, done and x')
  })

  it('leaves arithmetic and snake_case as typed', () => {
    expect(draw('2 * 3 * 4 and snake_case_name').textContent).toBe('2 * 3 * 4 and snake_case_name')
  })

  it('draws a list marker as a bullet, keeping the indent', () => {
    const box = draw('- one\n  * **two**')
    expect(box.textContent).toBe('• one\n  • two')
    expect(box.querySelector('strong')?.textContent).toBe('two')
  })

  it('keeps bold in the text colour when the tone is inherit', () => {
    expect(draw('**a**').querySelector('strong')?.className).toContain('text-foreground')
    expect(draw('**a**', 'inherit').querySelector('strong')?.className).not.toContain('text-foreground')
  })
})
