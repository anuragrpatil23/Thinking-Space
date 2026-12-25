// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DataTableBlock, formatTabPercentBlock } from '@/kit/UIKit'

afterEach(cleanup)

const ROWS = [{ id: 'oak', share: 0.07, kg: 12.5 }, { id: 'pine', share: 0.4, kg: 12 }, { id: 'birch', share: 0.65, kg: 125 }]
const names = () => ROWS.map(row => row.id).filter(id => screen.queryByText(id))
const open = (heading: string) => {
  render(<DataTableBlock rows={ROWS} rowKey={row => row.id} columns={[
    { key: 'id', header: 'Tree', value: row => row.id },
    { key: 'share', header: 'Alive', value: row => row.share, formatValue: value => formatTabPercentBlock(value) },
    { key: 'kg', header: 'Kilos', value: row => row.kg },
  ]} />)
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${heading}: sort`) }))
}
const more = (words: string) => fireEvent.change(screen.getByLabelText('More than'), { target: { value: words } })

it('a column that shows 40% is filtered by 40, and says so', () => {
  open('Alive')
  more('30')
  expect(names()).toEqual(['pine', 'birch'])
  more('50%')
  expect(names()).toEqual(['birch'])
  more('7')
  expect(document.body.textContent).toContain('more than 7%')
})

it('12,5 is twelve and a half, not 125', () => {
  open('Kilos')
  more('12,4')
  expect(names()).toEqual(['oak', 'birch'])
  more('1,200')
  expect(names()).toEqual([])
})
