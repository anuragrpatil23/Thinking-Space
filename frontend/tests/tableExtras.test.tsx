// @vitest-environment jsdom
import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock } from '@/kit/UIKit'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
const PLANTS = ['Tomato', 'Basil', 'Leek'].map((name, at) => ({ id: name, name, kg: at + 1 }))
const drawn = vi.fn()

/** What the harvest would be in a wet year: it lives off the table's rows, and what is asked shows in them. */
function Garden() {
  const [rain, setRain] = useState<number | null>(null)
  return (
    <DataTableBlock
      rows={PLANTS}
      columns={[{ key: 'name', header: 'Plant', filterValue: (plant: typeof PLANTS[number]) => plant.name }, { key: 'kg', header: 'Harvest' }, ...(rain ? [{ key: 'wet', header: 'If wet', value: (plant: typeof PLANTS[number]) => plant.kg * rain }] : [])]}
      rowKey={plant => plant.id}
      layoutId="garden"
      tools={layoutOf.isPhone ? undefined : true}
      initialFilters={{ name: ['Tomato', 'Leek'] }}
      extras={[{
        key: 'rain', label: 'What if', icon: FlaskConical,
        draw: (rows) => { drawn(); return <Rain count={rows.length} onAsk={setRain} /> },
        note: rows => `${rows.length} plants thirsty`,
        asked: rain ? { words: `${rain} times the rain`, onClear: () => setRain(null) } : undefined,
      }]}
    />
  )
}
function Rain({ count, onAsk }: { count: number; onAsk: (rain: number) => void }) {
  const [typed, setTyped] = useState('')
  return <label>Rain on {count} plants <input value={typed} onChange={(event) => { setTyped(event.target.value); onAsk(Number(event.target.value)) }} /></label>
}
const word = () => screen.getByRole('button', { name: /^What if/ })
const field = () => screen.queryByLabelText<HTMLInputElement>(/^Rain on/)

describe('what belongs to a table, but is not always needed', () => {
  it('has a piece of its own in the middle of the bar, opens in the card of the table, is made only then, and is gone by the same press', () => {
    render(<Garden />)
    expect(drawn).not.toHaveBeenCalled()
    expect(word().closest('.ltm-table-middle')).toBeTruthy()
    // What it says, and what it is given, are of the rows that the filters leave
    expect(word().textContent).toBe('What if · 2 plants thirsty')
    fireEvent.click(word())
    expect(word().getAttribute('aria-expanded')).toBe('true')
    expect(field()!.closest('.ltm-table-card')).toBeTruthy()
    expect(screen.getByLabelText('Rain on 2 plants')).toBeTruthy()
    fireEvent.click(word())
    expect(field()).toBeNull()
  })

  it('says what is asked in the same place, keeps it while closed, and one press takes it away, open or closed', () => {
    render(<Garden />)
    fireEvent.click(word())
    fireEvent.change(field()!, { target: { value: '2' } })
    expect(word().textContent).toBe('What if 2 times the rain')
    fireEvent.click(word())
    expect(screen.getByText('If wet')).toBeTruthy()
    fireEvent.click(word())
    expect(field()!.value).toBe('2')
    // Cleared while it is open, nothing is left typed in it
    fireEvent.click(screen.getByRole('button', { name: 'Clear What if' }))
    expect(field()!.value).toBe('')
    expect(screen.queryByText('If wet')).toBeNull()
    fireEvent.change(field()!, { target: { value: '3' } })
    fireEvent.click(word())
    fireEvent.click(screen.getByRole('button', { name: 'Clear What if' }))
    expect(screen.queryByText('If wet')).toBeNull()
    expect(word().textContent).toBe('What if · 2 plants thirsty')
  })

  it('stands over the table on a phone too, not in a menu', () => {
    layoutOf.isPhone = true
    render(<Garden />)
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    fireEvent.click(word())
    expect(field()).toBeTruthy()
  })
})
