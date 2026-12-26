// @vitest-environment jsdom
import { useState } from 'react'
import { Sprout } from 'lucide-react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock } from '@/kit/UIKit'
import { readTableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
const GROWING = ['Tomato', 'Basil', 'Leek'].map((name, at) => ({ id: name, name, kg: at + 1 }))
const PICKED = ['Carrot', 'Pea'].map((name, at) => ({ id: name, name, kg: at + 10 }))
const COLUMNS = [{ key: 'name', header: 'Plant' }, { key: 'kg', header: 'Harvest', align: 'right' as const }]
const ROWS: Record<string, typeof GROWING> = { growing: GROWING, picked: PICKED, lost: [] }

function Garden(extra: Partial<Parameters<typeof DataTableBlock<typeof GROWING[number]>>[0]>) {
  const [view, setView] = useState('growing')
  return (
    <DataTableBlock
      rows={ROWS[view]}
      columns={COLUMNS}
      rowKey={plant => plant.id}
      layoutId="garden"
      tools
      rowWord="plants"
      views={{ label: 'Which plants', value: view, onChange: setView, options: [{ value: 'growing', label: 'Growing', count: 3 }, { value: 'picked', label: 'Picked', count: 2 }, { value: 'lost', label: 'Lost', count: 0 }] }}
      empty={<p>None lost</p>}
      {...extra}
    />
  )
}
const names = () => [...document.querySelectorAll('tbody tr[data-line]')].map(row => row.querySelector('td')?.textContent)
const cell = (line: number, column: number) => document.querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const tools = () => document.querySelector<HTMLElement>('[data-table-tools]')!
const views = () => screen.getByRole('group', { name: 'Which plants' })
const size = () => document.querySelector<HTMLElement>('.ltm-table-fades')!.style.getPropertyValue('zoom')

describe('the two tabs over a table', () => {
  it('shows which rows there are at the left, and the page gives those of the one chosen', () => {
    render(<Garden />)
    expect(names()).toEqual(['Tomato', 'Basil', 'Leek'])
    const picked = within(views()).getByRole('button', { name: /Picked/ })
    picked.focus()
    fireEvent.click(picked)
    expect(names()).toEqual(['Carrot', 'Pea'])
    expect(picked.getAttribute('aria-pressed')).toBe('true')
    expect(document.activeElement).toBe(picked)
  })

  it('says at the left which rows, and at the right how they are shown', () => {
    render(<Garden action={{ label: 'Add plant', onClick: () => {} }} menu={[]} />)
    const buttons = (where: string) => within(document.querySelector<HTMLElement>(where)!).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent)
    expect(buttons('.ltm-table-left')).toEqual(['Add plant', 'Growing 3', 'Picked 2', 'Lost 0', 'Filter', 'Find in the table'])
    expect(buttons('.ltm-table-tab')).toEqual(['Columns', 'Table', 'Chart', 'More'])
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    expect(screen.getByRole('searchbox').closest('.ltm-table-left')).toBeTruthy()
  })

  it('leaves a way back from a choice with nothing in it', () => {
    render(<Garden />)
    fireEvent.click(within(views()).getByRole('button', { name: /Lost/ }))
    expect(screen.getByText('None lost')).toBeTruthy()
    fireEvent.click(within(views()).getByRole('button', { name: /Growing/ }))
    expect(screen.queryByText('None lost')).toBeNull()
    expect(names()).toHaveLength(3)
  })

  it('always says how many rows and how many columns, side by side, and how many of them match', () => {
    render(<Garden />)
    expect(tools().textContent).toContain('3 plants2 columns')
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find' }), { target: { value: 'leek' } })
    expect(tools().textContent).toContain('1 of 3 plants')
    cleanup()
    render(<Garden views={{ label: 'Which plants', value: 'growing', onChange: () => {}, options: [{ value: 'growing', label: 'Growing' }] }} />)
    expect(tools().textContent).toContain('3 plants')
  })

  it('adds up selected cells in the right tab, with the views still in place', async () => {
    render(<Garden />)
    fireEvent.pointerDown(cell(0, 1), { button: 0 })
    fireEvent.pointerMove(cell(2, 1))
    fireEvent.pointerUp(cell(2, 1))
    await untilDrawnBlock(() => expect(document.querySelector('[data-table-sum]')?.textContent).toContain('Total 6'))
    expect(within(views()).getAllByRole('button')).toHaveLength(3)
  })

  it('has the one action beside the views, and comes in the order left, right, table', () => {
    const add = vi.fn()
    render(<Garden action={{ label: 'Add plant…', onClick: add }} menu={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Add plant…' }))
    expect(add).toHaveBeenCalledOnce()
    const order = [screen.getByRole('button', { name: 'Add plant…' }), screen.getByRole('button', { name: /Growing/ }), screen.getByRole('button', { name: 'Find in the table' }), screen.getByRole('button', { name: 'More' }), screen.getByRole('group', { name: /^Table:/ })]
    for (let at = 1; at < order.length; at += 1) expect(order[at - 1].compareDocumentPosition(order[at]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('the page\'s own controls on the bar (barStart)', () => {
  const start = <button type="button">Saved lists</button>
  const left = () => document.querySelector<HTMLElement>('.ltm-table-left')!

  it('stand in the left tab, between the action and the views, on the line of the table\'s own tools', () => {
    render(<Garden barStart={start} action={{ label: 'Add plant…', onClick: () => {} }} />)
    expect(within(left()).getAllByRole('button').slice(0, 3).map(button => button.textContent?.replace(/\W*3$/, ''))).toEqual(['Add plant…', 'Saved lists', 'Growing'])
    expect(document.querySelector('.ltm-table-tabs')!.contains(screen.getByRole('button', { name: 'Find in the table' }))).toBe(true)
  })

  it('are there without the table\'s own tools, and over a table with no rows', () => {
    render(<Garden barStart={start} views={undefined} tools={false} filterable={false} />)
    expect(left().textContent).toBe('Saved lists')
    expect(document.querySelector('.ltm-table-tab')).toBeNull()
    cleanup()
    render(<Garden barStart={start} views={undefined} rows={[]} />)
    expect(left().textContent).toBe('Saved lists')
    expect(screen.getByText('None lost')).toBeTruthy()
  })
})

describe('the looks a page gives beside the table and its chart', () => {
  const looks = [{ key: 'beds', label: 'Beds', icon: Sprout, draw: (plants: typeof GROWING) => <p data-beds="">{plants.map(plant => plant.name).join(' ')}</p> }]
  const beds = () => document.querySelector('[data-beds]')?.textContent
  const show = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Show as' })).getByRole('button', { name }))

  it('stand between the two, and draw the rows that the views and Find leave', () => {
    render(<Garden looks={looks} />)
    expect(within(screen.getByRole('group', { name: 'Show as' })).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Table', 'Beds', 'Chart'])
    show('Beds')
    expect(beds()).toBe('Tomato Basil Leek')
    expect(tools().textContent).toContain('3 plants2 columns')
    fireEvent.click(within(views()).getByRole('button', { name: /Picked/ }))
    expect(beds()).toBe('Carrot Pea')
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find' }), { target: { value: 'pea' } })
    expect(beds()).toBe('Pea')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find' }), { target: { value: 'zzz' } })
    expect(beds()).toBeUndefined()
    expect(document.querySelector('.ltm-table-card')?.textContent).toContain('No plants match “zzz”.')
  })

  it('stay as they were left, on a phone too, and a look that is gone is the table', () => {
    render(<Garden looks={looks} />)
    show('Beds')
    cleanup()
    layoutOf.isPhone = true
    render(<Garden looks={looks} />)
    expect(beds()).toBe('Tomato Basil Leek')
    cleanup()
    layoutOf.isPhone = false
    render(<Garden />)
    expect(names()).toHaveLength(3)
    expect(document.querySelector('.ltm-table-fades')!.className).not.toContain('hidden')
  })
})

describe('the menu at the end of the right tab', () => {
  const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'More' }))

  it('has the page\'s entries and the size, which is remembered', () => {
    const tick = vi.fn()
    const table = <Garden menu={[{ key: 'old', label: 'Show old ones', checked: false, onClick: tick }]} />
    render(table)
    expect(size()).toBe('')
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Size: more' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Size: more' }))
    expect(size()).toBe('1.2')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Show old ones' }))
    expect(tick).toHaveBeenCalledOnce()
    cleanup()
    render(table)
    expect(size()).toBe('1.2')
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /^Size: 120%/ }))
    expect(size()).toBe('')
  })

  it('goes no further than it can be read, and takes nothing else out of what is kept', () => {
    localStorage.clear()
    render(<Garden menu={[]} />)
    openMenu()
    for (let at = 0; at < 6; at += 1) { const less = screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Size: less' }); if (!less.disabled) fireEvent.click(less) }
    expect(size()).toBe('0.7')
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Size: less' }).disabled).toBe(true)
    expect(readTableLayoutBlock({ hidden: ['kg'], size: 5000 })).toMatchObject({ hidden: ['kg'], size: undefined })
  })

  it('has no size on a phone, and is not there with nothing in it', () => {
    layoutOf.isPhone = true
    render(<Garden menu={[]} exports={false} />)
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    expect(views()).toBeTruthy()
    cleanup()
    render(<Garden menu={[{ key: 'old', label: 'Show old ones', onClick: () => {} }]} />)
    openMenu()
    expect(screen.getByText('Show old ones')).toBeTruthy()
    expect(screen.queryByText('Size')).toBeNull()
  })
})

describe('a table that asks for none of it', () => {
  it('has only Filter and Find at the left, a menu for its file alone and its own count', () => {
    render(<Garden views={undefined} />)
    const left = document.querySelector<HTMLElement>('.ltm-table-left')!
    expect(within(left).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Filter', 'Find in the table'])
    expect(document.querySelector('.ltm-table-middle')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getAllByRole('menuitem').map(entry => entry.textContent)).toEqual(['Export what is shown'])
    expect(tools().textContent).toContain('3 plants')
    cleanup()
    // Without the tools too it has nothing over its card
    render(<Garden views={undefined} tools={false} />)
    expect(document.querySelector('.ltm-table-left')).toBeNull()
    expect(document.querySelector('.ltm-table-card')!.className).not.toContain('rounded-tl-none')
    cleanup()
    render(<DataTableBlock rows={[]} columns={COLUMNS} rowKey={() => ''} empty={<p>None yet</p>} />)
    expect(document.querySelector('.ltm-table-card')).toBeNull()
  })
})

describe('columns kept in view', () => {
  const WIDE = [...COLUMNS, { key: 'bed', header: 'Bed' }, { key: 'sown', header: 'Sown' }]
  const heads = () => [...document.querySelectorAll('thead th')].map(head => head.textContent)
  const press = (heading: string, line: string) => { fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${heading}: `) })); fireEvent.click(screen.getByRole('button', { name: line })) }
  const sizes = (wide: number) => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(wide)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
  }
  afterEach(() => { vi.restoreAllMocks() })

  it('stands beside the first, stays after a reload, and is let go again', () => {
    sizes(900)
    const { unmount } = render(<Garden columns={WIDE} />)
    press('Sown', 'Keep in view')
    expect(heads()).toEqual(['Plant', 'Sown', 'Harvest', 'Bed'])
    expect(document.querySelectorAll('thead th.sticky.ltm-table-pin-edge')).toHaveLength(1)
    unmount()
    render(<Garden columns={WIDE} />)
    expect(heads()[1]).toBe('Sown')
    fireEvent.click(screen.getByRole('button', { name: /^Bed: / }))
    expect(screen.getByRole('button', { name: 'Keep in view: no room left' }).hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    press('Sown', 'Let it scroll')
    expect(heads()).toEqual(['Plant', 'Harvest', 'Bed', 'Sown'])
  })

  it('is not offered where nothing scrolls', () => {
    sizes(600)
    render(<Garden columns={WIDE} />)
    fireEvent.click(screen.getByRole('button', { name: /^Bed: / }))
    expect(screen.queryByRole('button', { name: /Keep in view/ })).toBeNull()
  })
})
