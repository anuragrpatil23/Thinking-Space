// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Copy } from 'lucide-react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

afterEach(cleanup)

const theButton = () => screen.getByRole<HTMLButtonElement>('button')

describe('Button', () => {
  it('with words always has a fill or an edge, and only an icon is bare', () => {
    for (const [variant, destructive] of [[undefined, false], [undefined, true], ['outline', false], ['outline', true]] as const) {
      render(<Button variant={variant} destructive={destructive}>Cancel</Button>)
      expect(theButton().className).toMatch(/(^| )shadow-press-(filled|edge)( |$)/)
      expect(theButton().className).toMatch(/(^| )bg-(main|remove|control)( |$)/)
      cleanup()
    }
    render(<Button variant="soft">Done</Button>)
    expect(theButton().className).toMatch(/(^| )bg-foreground/)
    cleanup()
    render(<Button square aria-label="Copy"><Copy /></Button>)
    expect(theButton().className).not.toMatch(/(^| )(shadow-press|bg-(main|remove|control))/)
  })

  it('disabled is an edge and faint words, never the grey fill of a soft one', () => {
    for (const variant of [undefined, 'outline', 'soft'] as const) {
      render(<Button variant={variant} disabled>Save</Button>)
      expect(theButton().className).toMatch(/disabled:bg-transparent.*disabled:shadow-press-off/)
      cleanup()
    }
  })

  it('has the height of a field, and no other', () => {
    for (const [size, height] of [['sm', 'h-7'], [undefined, 'h-8'], ['lg', 'h-9']] as const) {
      render(<Button size={size}>Save</Button>)
      expect(theButton().classList.contains(height)).toBe(true)
      expect(theButton().classList.contains('ltm-touch-target')).toBe(false)
      cleanup()
    }
  })

  it('while busy it cannot be pressed again, nor send its form, and keeps its name and focus', () => {
    const onClick = vi.fn()
    const onSubmit = vi.fn(event => event.preventDefault())
    const form = (busy: boolean) => <form onSubmit={onSubmit}><Button type="submit" busy={busy} onClick={onClick}>Save</Button></form>
    const { rerender } = render(form(false))
    theButton().focus()
    rerender(form(true))
    fireEvent.click(theButton())
    expect(onClick).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(theButton().getAttribute('aria-busy')).toBe('true')
    expect(theButton().textContent).toContain('Save')
    expect(screen.getByRole('status').textContent).toBe('Working')
    expect(document.activeElement).toBe(theButton())
    rerender(form(false))
    fireEvent.click(theButton())
    expect(onClick).toHaveBeenCalledOnce()
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('says that it worked, and goes back', () => {
    const { rerender } = render(<Button done="Copied">Copy link</Button>)
    expect(screen.getByRole('status').textContent).toBe('Copied')
    rerender(<Button done={null}>Copy link</Button>)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('is a toggle only when told whether it is on', () => {
    const { rerender } = render(<Button variant="outline">Contents</Button>)
    expect(theButton().hasAttribute('aria-pressed')).toBe(false)
    rerender(<Button variant="outline" on>Contents</Button>)
    expect(theButton().getAttribute('aria-pressed')).toBe('true')
    expect(theButton().classList.contains('ltm-on')).toBe(true)
  })

  it('as a link keeps the look on the link itself', () => {
    render(<Button asChild variant="outline"><a href="#guide">Read the guide</a></Button>)
    expect(screen.getByRole('link').className).toContain('rounded-press')
  })
})

describe('IconButtonBlock', () => {
  it('has a name, a ref, and the props of a button', () => {
    const ref = createRef<HTMLButtonElement>()
    render(<IconButtonBlock ref={ref} icon={Copy} label="Copy link" active aria-expanded={false} />)
    expect(screen.getByRole('button', { name: 'Copy link' })).toBe(ref.current)
    expect(ref.current?.getAttribute('aria-pressed')).toBe('true')
    expect(ref.current?.getAttribute('aria-expanded')).toBe('false')
  })
})
