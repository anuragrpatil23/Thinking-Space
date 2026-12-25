// @vitest-environment jsdom
import { useRef, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { PopoverBlock, type PopoverBlockProps } from '@/components/lego_blocks/units/ui/PopoverBlock'
import KeptSheetFocusBlock from '@/components/lego_blocks/units/KeptSheetFocusBlock'
import { KeptLayerBlock } from '@/components/lego_blocks/units/KeptLayerBlock'
import { SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'

// The kit's overlays at the window's edges and over one another. The page is a made-up one with
// fixed sizes: jsdom lays nothing out, so an anchor's box and an overlay's natural size are given
// here, and an overlay is as tall as that or its own max-height, as a browser would draw it.

const WINDOW = { width: 800, height: 500 }
let natural = { width: 200, height: 120 }

const px = (value: string) => (value.endsWith('px') ? parseFloat(value) : Infinity)
const overlayBox = (element: HTMLElement) => {
  const width = Math.min(natural.width, px(element.style.maxWidth))
  const height = Math.min(natural.height, px(element.style.maxHeight))
  return new DOMRect(parseFloat(element.style.left) || 0, parseFloat(element.style.top) || 0, width, height)
}
const boxOf = (element: Element) => {
  if (element instanceof HTMLElement && element.dataset.ltmPopover !== undefined) return overlayBox(element)
  const at = element instanceof HTMLElement ? element.dataset.at : undefined
  if (at) return new DOMRect(...(at.split(',').map(Number) as [number, number, number, number]))
  return element === document.documentElement || element === document.body ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : new DOMRect()
}

beforeEach(() => {
  natural = { width: 200, height: 120 }
  Object.assign(window, { innerWidth: WINDOW.width, innerHeight: WINDOW.height })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return boxOf(this) })
  for (const [name, side] of [['offsetWidth', 'width'], ['offsetHeight', 'height'], ['clientWidth', 'width'], ['clientHeight', 'height']] as const) {
    vi.spyOn(name.startsWith('offset') ? HTMLElement.prototype : Element.prototype, name as never, 'get' as never)
      .mockImplementation(function (this: Element) { return boxOf(this)[side] } as never)
  }
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-keyboard-nav')
})

const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })

function Hung({ at, gone = false, onClose = () => {}, children = 'words', ...place }: Partial<PopoverBlockProps> & { at: string; gone?: boolean; children?: ReactNode }) {
  const button = useRef<HTMLButtonElement | null>(null)
  return (
    <>
      {!gone && <button ref={button} data-at={at}>open</button>}
      <PopoverBlock anchor={button} onClose={onClose} label="panel" {...place}>{children}</PopoverBlock>
    </>
  )
}

/** Drawn inside the window's margin, and able to scroll when its content is taller. */
function expectOnScreen(element: HTMLElement, bottomInset = 8) {
  const box = overlayBox(element)
  expect(box.left).toBeGreaterThanOrEqual(8)
  expect(box.top).toBeGreaterThanOrEqual(8)
  expect(box.right).toBeLessThanOrEqual(window.innerWidth - 8)
  expect(box.bottom).toBeLessThanOrEqual(window.innerHeight - bottomInset)
  if (natural.height > box.height) expect(element.className).toMatch(/overflow-y-auto|flex flex-col overflow-hidden/)
}

describe('a popover stays on the window', () => {
  const anchors: Record<string, string> = {
    'top left': '0,0,30,30', 'top right': '770,0,30,30', 'bottom left': '0,470,30,30', 'bottom right': '770,470,30,30', middle: '385,235,30,30',
  }
  const sizes = { small: [200, 120], tall: [200, 3000], wide: [3000, 120], 'tall and wide': [3000, 3000] } as const
  for (const [where, at] of Object.entries(anchors)) {
    for (const [name, [width, height]] of Object.entries(sizes)) {
      for (const side of ['bottom', 'top', 'left', 'right'] as const) {
        it(`${name}, ${side} of a button at the ${where}`, async () => {
          natural = { width, height }
          render(<Hung at={at} side={side} />)
          await settle()
          expectOnScreen(screen.getByRole('dialog', { name: 'panel' }))
        })
      }
    }
  }

  it('drops below its button, and turns above it when there is no room below', async () => {
    const { rerender } = render(<Hung at="100,100,30,30" />)
    await settle()
    expect(overlayBox(screen.getByRole('dialog')).top).toBe(134)
    rerender(<Hung at="100,450,30,30" />)
    fireEvent(window, new Event('resize'))
    await settle()
    expect(overlayBox(screen.getByRole('dialog')).bottom).toBe(446)
  })

  it('in the smallest windows, and when the window shrinks while it is open', async () => {
    natural = { width: 380, height: 900 }
    render(<Hung at="700,10,30,30" />)
    await settle()
    Object.assign(window, { innerWidth: 320, innerHeight: 280 })
    fireEvent(window, new Event('resize'))
    await settle()
    expectOnScreen(screen.getByRole('dialog'))
  })

  it('above the home bar and the on-screen keyboard', async () => {
    document.documentElement.style.setProperty('--ltm-safe-bottom', '34px')
    natural = { width: 200, height: 3000 }
    render(<Hung at="100,100,30,30" />)
    await settle()
    expectOnScreen(screen.getByRole('dialog'), 34)
    document.documentElement.style.setProperty('--ltm-keyboard-inset', '240px')
    fireEvent(window, new Event('resize'))
    await settle()
    expectOnScreen(screen.getByRole('dialog'), 248)
  })

  it('closes when what it hangs on has gone', async () => {
    const onClose = vi.fn()
    const { rerender } = render(<Hung at="100,100,30,30" onClose={onClose} />)
    await settle()
    expect(onClose).not.toHaveBeenCalled()
    rerender(<Hung at="100,100,30,30" onClose={onClose} gone />)
    fireEvent(window, new Event('resize'))
    await settle()
    expect(onClose).toHaveBeenCalled()
  })

  it('a menu at the pointer in the far corner', async () => {
    natural = { width: 260, height: 2000 }
    render(<ContextMenuBlock entries={[{ key: 'a', label: 'A', onClick: () => {} }]} position={{ x: 799, y: 499 }} onClose={() => {}} />)
    await settle()
    expectOnScreen(screen.getByRole('menu'))
    expect(overlayBox(screen.getByRole('menu')).height).toBe(350)
  })
})

describe('overlays over one another', () => {
  function SheetWithMenu({ closed, menuClosed }: { closed: () => void; menuClosed: () => void }) {
    const button = useRef<HTMLButtonElement | null>(null)
    const [open, setOpen] = useState(false)
    return (
      <SheetFrameBlock sheetKey="test" defaultWidth={400} onClose={closed} ariaLabel="sheet">
        <button ref={button} onClick={() => setOpen(true)}>more</button>
        <button>last</button>
        {open && <ContextMenuBlock position={button} onClose={() => { menuClosed(); setOpen(false) }} entries={[{ key: 'a', label: 'Apple', onClick: () => {} }, { key: 'b', label: 'Pear', onClick: () => {} }]} />}
      </SheetFrameBlock>
    )
  }

  it('a menu opened in a sheet is drawn above it, and Escape closes only the menu', async () => {
    const closed = vi.fn(); const menuClosed = vi.fn()
    render(<SheetWithMenu closed={closed} menuClosed={menuClosed} />)
    fireEvent.click(screen.getByText('more'))
    await settle()
    const sheetLayer = Number((screen.getByRole('dialog', { name: 'sheet' }).parentElement as HTMLElement).style.zIndex)
    expect(Number(screen.getByRole('menu').style.zIndex)).toBeGreaterThan(sheetLayer)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(menuClosed).toHaveBeenCalledTimes(1)
    expect(closed).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('a press outside closes the menu and leaves the sheet; one inside, or on its button, does not', async () => {
    const closed = vi.fn(); const menuClosed = vi.fn()
    render(<SheetWithMenu closed={closed} menuClosed={menuClosed} />)
    fireEvent.click(screen.getByText('more'))
    fireEvent.pointerDown(screen.getByText('Apple'))
    fireEvent.pointerDown(screen.getByText('more'))
    expect(menuClosed).not.toHaveBeenCalled()
    fireEvent.pointerDown(screen.getByText('last'))
    expect(menuClosed).toHaveBeenCalledTimes(1)
    expect(closed).not.toHaveBeenCalled()
  })

  it('hears no key and takes no focus while its place is hidden behind another', async () => {
    const closed = vi.fn(); const front = vi.fn()
    const page = (active: boolean) => (
      <>
        <KeptLayerBlock active={active} className="">
          <SheetFrameBlock sheetKey="test" defaultWidth={400} onClose={closed} ariaLabel="behind"><input aria-label="typed" /></SheetFrameBlock>
        </KeptLayerBlock>
        <KeptLayerBlock active={!active} className="">{!active && <SheetFrameBlock sheetKey="front" defaultWidth={400} onClose={front} ariaLabel="front"><button>one</button><button>two</button></SheetFrameBlock>}</KeptLayerBlock>
      </>
    )
    const { rerender } = render(page(true))
    fireEvent.change(screen.getByLabelText('typed'), { target: { value: 'half a sentence' } })
    rerender(page(false))
    const behind = screen.getByLabelText('typed').closest<HTMLElement>('[aria-hidden="true"]')!
    expect(behind.inert).toBe(true)
    expect(behind.style.opacity).toBe('0')
    const edge = screen.getByRole('separator')
    edge.focus()
    fireEvent.keyDown(edge, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByText('one'))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(front).toHaveBeenCalledTimes(1)
    expect(closed).not.toHaveBeenCalled()
    rerender(page(true))
    expect(behind.inert).toBe(false)
    expect((screen.getByLabelText('typed') as HTMLInputElement).value).toBe('half a sentence')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('a dialog that opens in a hidden place leaves the focus in the place in front', () => {
    render(<><KeptLayerBlock active={false} className=""><DialogBlock title="Late" onClose={() => {}} /></KeptLayerBlock><input aria-label="front" autoFocus /></>)
    expect(document.activeElement).toBe(screen.getByLabelText('front'))
  })

  it('Tab goes round inside a sheet and does not reach the page behind', () => {
    render(<><button>behind</button><SheetWithMenu closed={() => {}} menuClosed={() => {}} /></>)
    // The sheet's edge, which the arrow keys move, comes last
    const edge = screen.getByRole('separator')
    edge.focus()
    fireEvent.keyDown(edge, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByText('more'))
    fireEvent.keyDown(screen.getByText('more'), { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(edge)
  })

  it('a dialog takes the focus and gives it back', () => {
    function Page() {
      const [open, setOpen] = useState(false)
      return <><button onClick={() => setOpen(true)}>ask</button>{open && <DialogBlock title="Sure?" onClose={() => setOpen(false)} />}</>
    }
    render(<Page />)
    screen.getByText('ask').focus()
    fireEvent.click(screen.getByText('ask'))
    expect(document.activeElement).toBe(screen.getByRole('dialog'))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByText('ask'))
  })

  it('a screen reader hears the dialog and what is announced, not the page behind, and the page again afterwards', async () => {
    // As a browser reads it: any case of "true"
    const heard = (element: Element) => { for (let at: Element | null = element; at; at = at.parentElement) if (at.getAttribute('aria-hidden')?.toLowerCase() === 'true') return false; return true }
    function Page() {
      const [open, setOpen] = useState(false)
      const [menu, setMenu] = useState(false)
      const more = useRef<HTMLButtonElement | null>(null)
      return <>
        <main><button onClick={() => setOpen(true)}>ask</button><p>page</p><section aria-hidden={false}><p>place in front</p></section><section aria-hidden><p>place behind</p></section></main>
        <div aria-live="polite">Moved. Undo</div>
        {open && <DialogBlock title="Sure?" onClose={() => setOpen(false)}><button ref={more} data-at="100,100,30,30" onClick={() => setMenu(true)}>more</button>{menu && <PopoverBlock anchor={more} onClose={() => setMenu(false)} label="panel">words</PopoverBlock>}</DialogBlock>}
      </>
    }
    const { container } = render(<Page />)
    const before = container.innerHTML
    screen.getByText('ask').focus()
    fireEvent.click(screen.getByText('ask'))
    fireEvent.click(screen.getByText('more'))
    await settle()
    const behind = ['ask', 'page', 'place in front'].map(text => screen.getByText(text))
    expect(behind.map(heard)).toEqual([false, false, false])
    expect(['Sure?', 'more', 'words', 'Moved. Undo'].map(text => heard(screen.getByText(text)))).toEqual([true, true, true, true])
    // To the shell's CSS and the checks, "true" is a place that is not in front: this one still is
    expect(behind.some(element => element.closest('[aria-hidden="true"]'))).toBe(false)
    // Chrome will not hide what holds the focus: only the rest is
    act(() => behind[0].focus())
    expect(behind.map(heard)).toEqual([true, false, false])
    act(() => screen.getByText('more').focus())
    expect(behind.map(heard)).toEqual([false, false, false])
    fireEvent.keyDown(screen.getByText('more'), { key: 'Escape' })
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await settle()
    expect(screen.queryByText('Sure?')).toBeNull()
    expect(container.innerHTML).toBe(before)
  })

  it('a dialog that is a form starts in its first field, one that asks for none in itself', () => {
    const { rerender } = render(<DialogBlock title="Password" onClose={() => {}} onSubmit={() => {}}><input type="file" /><input aria-label="secret" /><input aria-label="second" /></DialogBlock>)
    expect(document.activeElement).toBe(screen.getByLabelText('secret'))
    // Drawn again as the person types: the focus is theirs.
    screen.getByLabelText('second').focus()
    rerender(<DialogBlock title="Password" onClose={() => {}} onSubmit={() => {}}><input type="file" /><input aria-label="secret" /><input aria-label="second" /></DialogBlock>)
    expect(document.activeElement).toBe(screen.getByLabelText('second'))
    cleanup()
    render(<DialogBlock title="Mine" onClose={() => {}} onSubmit={() => {}}><input aria-label="one" /><input aria-label="two" autoFocus /></DialogBlock>)
    expect(document.activeElement).toBe(screen.getByLabelText('two'))
  })

  it('arrows, Home, End and letters move in a menu opened with a click', () => {
    const row = (label: string, disabled = false) => ({ key: label, label, disabled, onClick: () => {} })
    render(<ContextMenuBlock position={{ x: 10, y: 10 }} onClose={() => {}} entries={[row('Apple'), row('Fig', true), row('Pear'), row('Plum')]} />)
    const press = (key: string) => { fireEvent.keyDown(document.activeElement ?? document.body, { key }); return document.activeElement?.textContent }
    expect(press('ArrowDown')).toBe('Apple')
    expect(press('ArrowDown')).toBe('Pear')
    expect(press('End')).toBe('Plum')
    expect(press('ArrowDown')).toBe('Apple')
    expect(press('p')).toBe('Pear')
    expect(press('l')).toBe('Plum')
  })
})

describe('with the keyboard only', () => {
  it('a menu drawn by hand in a popover answers the arrows and a row\'s first letters, but not over a field in it', async () => {
    render(
      <Hung at="100,100,80,20" role="menu">
        <button>Everyone</button><button disabled>Nobody</button><button>Me</button><input aria-label="find" />
      </Hung>,
    )
    await settle()
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByText('Everyone'))
    fireEvent.keyDown(document.activeElement!, { key: 'm' })
    expect(document.activeElement).toBe(screen.getByText('Me'))
    screen.getByLabelText('find').focus()
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement).toBe(screen.getByLabelText('find'))
  })

  it('a panel that is not a menu keeps its arrows', async () => {
    render(<Hung at="100,100,80,20"><button>One</button></Hung>)
    await settle()
    fireEvent.keyDown(document.body, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(document.body)
  })

  it('a kept sheet opened from a menu row takes the focus, gives it back to the menu\'s button, and is passed by while closed', async () => {
    function App() {
      const button = useRef<HTMLButtonElement | null>(null)
      const sheet = useRef<HTMLDivElement | null>(null)
      const [menu, setMenu] = useState(false)
      const [open, setOpen] = useState(false)
      return (
        <>
          <button ref={button} onClick={() => setMenu(true)}>more</button>
          {menu && <ContextMenuBlock position={button} onClose={() => setMenu(false)} entries={[{ key: 'a', label: 'Runs', onClick: () => setOpen(true) }]} />}
          <div ref={sheet} role="dialog" aria-label="runs" tabIndex={-1}><button>inside</button></div>
          <KeptSheetFocusBlock isOpen={open} sheet={sheet} layer={89} onClose={() => setOpen(false)} />
        </>
      )
    }
    document.documentElement.setAttribute('data-keyboard-nav', '')
    render(<App />)
    const sheet = screen.getByLabelText('runs')
    expect(sheet.inert).toBe(true)
    screen.getByText('more').focus()
    fireEvent.click(screen.getByText('more'))
    await settle()
    expect(document.activeElement).toBe(screen.getByRole('menuitem'))
    fireEvent.click(screen.getByRole('menuitem'))
    await settle()
    expect(sheet.inert).toBe(false)
    expect(document.activeElement).toBe(sheet)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await settle()
    expect(sheet.inert).toBe(true)
    expect(document.activeElement).toBe(screen.getByText('more'))
  })
})
