// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Copy } from 'lucide-react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '@/components/lego_blocks/units/ui/button'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

afterEach(() => { cleanup(); vi.useRealTimers() })

const theButton = () => screen.getByRole<HTMLButtonElement>('button')

describe('Button', () => {
  it('with words always has a fill or an edge, and only an icon is bare', () => {
    for (const [variant, destructive] of [[undefined, false], [undefined, true], ['outline', false], ['outline', true]] as const) {
      render(<Button variant={variant} destructive={destructive}>Cancel</Button>)
      expect(theButton().className).toMatch(/(^| )shadow-press-(filled|edge)( |$)/)
      expect(theButton().className).toMatch(/(^| )bg-(main|remove|control)( |$)/)
      cleanup()
    }
    render(<Button variant="accent">Done</Button>)
    expect(theButton().className).toMatch(/(^| )bg-selected-accent-solid( |$)/)
    cleanup()
    render(<Button square aria-label="Copy"><Copy /></Button>)
    expect(theButton().className).not.toMatch(/(^| )(shadow-press|bg-(main|remove|control))/)
  })

  it('disabled is an edge and faint words, never a fill', () => {
    for (const variant of [undefined, 'outline', 'accent'] as const) {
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
    vi.useFakeTimers()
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
    // Held at once; said and shown only when it takes a moment.
    expect(screen.getByRole('status').textContent).toBe('')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByRole('status').textContent).toBe('Working')
    expect(document.activeElement).toBe(theButton())
    rerender(form(false))
    fireEvent.click(theButton())
    expect(onClick).toHaveBeenCalledOnce()
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('puts the spinner where its icon is, and keeps its words', () => {
    vi.useFakeTimers()
    const spinner = () => theButton().querySelector('.animate-spin')
    const { rerender } = render(<Button busy><Copy />Store</Button>)
    expect(spinner()).toBeNull()
    expect(screen.getByText('Store').className).not.toContain('opacity-0')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByText('Store').className).not.toMatch(/(^| )opacity-0( |$)/)
    expect(screen.getByText('Store').className).toContain('[&>:first-child]:opacity-0')
    // Its icon is still there, unseen, so nothing moves.
    expect(theButton().querySelector('.lucide-copy')).not.toBeNull()
    rerender(<Button busy={false}><Copy />Store</Button>)
    expect(spinner()).toBeNull()
  })

  it('says what it is doing, in words that were part of its width from the start', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Button busy={false} busyLabel="Starting…">Start one</Button>)
    const words = () => screen.getByText('Starting…', { ignore: '[role=status]' })
    expect(words().className).toContain('opacity-0')
    expect(theButton().textContent).toContain('Start one')
    rerender(<Button busy busyLabel="Starting…">Start one</Button>)
    act(() => { vi.advanceTimersByTime(300) })
    expect(words().className).not.toContain('opacity-0')
    expect(screen.getByRole('status').textContent).toBe('Starting…')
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

describe('a menu whose entry is being done', () => {
  it('has its own button held, since the menu is gone', () => {
    vi.useFakeTimers()
    const entry = { key: 'store', label: 'Store', onClick: vi.fn() }
    const { rerender } = render(<OverflowMenuButtonBlock entries={[entry]} />)
    fireEvent.click(theButton())
    expect(screen.getByRole('menuitem').textContent).toBe('Store')
    fireEvent.click(screen.getByRole('menuitem'))
    rerender(<OverflowMenuButtonBlock entries={[{ ...entry, busy: true }]} />)
    expect(theButton().getAttribute('aria-busy')).toBe('true')
    fireEvent.click(theButton())
    expect(screen.queryByRole('menuitem')).toBeNull()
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
