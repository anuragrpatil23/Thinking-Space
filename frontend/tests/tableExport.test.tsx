// @vitest-environment jsdom
// "Export what is shown": the file holds what the table shows, and nothing it does not.
import { dayInFiguresBlock, setDayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import { setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'

const saved = vi.hoisted(() => [] as Array<{ name: string; lines: string[] }>)
vi.mock('@/services/lego_blocks/integrations/downloadFileBlock', () => ({ downloadFileBlock: (name: string, parts: string[]) => { saved.push({ name, lines: parts.join('').trimEnd().split('\n') }) } }))
const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); saved.length = 0; layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; bed: string; day: string; kg: number | null; under?: Plant[] }
const PLANTS: Plant[] = [
  { id: 'Leek, blue', bed: 'North', day: '2026-05-02', kg: 1200.5 },
  { id: 'Pea', bed: 'South', day: '2026-04-20', kg: 2 },
  { id: 'Kale', bed: 'North', day: '2025-04-11', kg: null },
  { id: 'Rübe', bed: 'North', day: '2025-09-01', kg: 8 },
]
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'id', header: 'Plant' },
  { key: 'bed', header: 'Bed' },
  { key: 'day', header: 'Sown' },
  { key: 'kg', header: 'Harvest', align: 'right', formatValue: kg => `${kg.toLocaleString('en-US')} kg` },
]
const draw = (more: Partial<Parameters<typeof DataTableBlock<Plant>>[0]> = {}) => render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={row => row.id} tools rowWord="plants" {...more} />)
const save = () => {
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Export what is shown' }))
  return saved[saved.length - 1]
}

describe('Export what is shown', () => {
  it('has the rows a filter leaves, as they are sorted, with the columns that are on, and plain values', () => {
    draw({ initialFilters: { bed: ['North'] }, initialSort: { key: 'id', direction: 'desc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Sown/ }))
    expect(save()).toEqual({ name: 'plants.csv', lines: ['\uFEFFPlant,Bed,Harvest', 'Rübe,North,8', '"Leek, blue",North,1200.5', 'Kale,North,'] })
  })

  it('has what is folded away and past the limit, and what lies under a row set in', () => {
    draw({ limit: 1, exportName: 'Beds: all/now', childrenOf: row => row.under ?? [], rowFolds: row => Boolean(row.under), rows: [{ ...PLANTS[1], under: [{ id: 'Early pea', bed: 'South', day: '2026-04-21', kg: 1 }] }, PLANTS[2]] })
    expect(screen.queryByText('Early pea')).toBeNull()
    expect(save()).toEqual({ name: 'Beds- all-now.csv', lines: ['Plant,Bed,Sown,Harvest', 'Pea,South,2026-04-20,2', '    Early pea,South,2026-04-21,1', 'Kale,North,2025-04-11,'] })
  })

  it('has a group as a column of its own, but where a column on screen says the same', () => {
    const own = { groups: [{ id: 'n', label: 'By the wall' }, { id: 's', label: 'By the road' }], groupOf: (row: Plant) => (row.bed === 'North' ? 'n' : 's'), foldGroups: true, groupStartsOpen: () => false, rows: PLANTS.slice(0, 2) }
    draw({ ...own, groupName: 'Place' })
    expect(save().lines).toEqual(['Place,Plant,Bed,Sown,Harvest', 'By the wall,"Leek, blue",North,2026-05-02,1200.5', 'By the road,Pea,South,2026-04-20,2'])
    cleanup()
    draw({ rows: PLANTS.slice(0, 3) })
    fireEvent.click(screen.getByRole('button', { name: /^Group/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bed' }))
    expect(save().lines).toEqual(['Plant,Bed,Sown,Harvest', '"Leek, blue",North,2026-05-02,1200.5', 'Kale,North,2025-04-11,', 'Pea,South,2026-04-20,2'])
  })

  it('hands on no text that a sheet would run as a formula', () => {
    const names = ['=HYPERLINK("x")', '+1+cmd', '@sum', '-2+3', '-5 kg', '+3.2%', '-', 'plain = words']
    draw({ rows: names.map((id, at) => ({ id, bed: 'North', day: '2026-01-01', kg: -at })) })
    expect(save().lines.slice(1).map(line => line.replace(/,North.*/, ''))).toEqual(['"\'=HYPERLINK(""x"")"', "'+1+cmd", "'@sum", "'-2+3", '-5 kg', '+3.2%', '-', 'plain = words'])
    expect(save().lines[2]).toMatch(/,-1$/)
  })

  it('writes days as the person writes them where they chose so, a group of one day too', () => {
    setRegionFormatBlock('en-GB')
    const days = { rows: PLANTS.slice(0, 1), groups: [{ id: '2026-05-02', label: 'May 2' }], groupOf: () => '2026-05-02', groupName: 'On' }
    draw(days)
    expect(save().lines[1]).toBe('2026-05-02,"Leek, blue",North,2026-05-02,1200.5')
    cleanup()
    setDayStyleBlock('figures')
    draw(days)
    expect(save().lines[1]).toBe('02/05/2026,"Leek, blue",North,02/05/2026,1200.5')
    // On the screen too, where the table writes the day itself.
    expect(screen.getAllByText('02/05/2026').length).toBeGreaterThan(0)
    expect(dayInFiguresBlock('2026-02-31')).toBe('2026-02-31')
    setRegionFormatBlock('en-US')
    expect(dayInFiguresBlock('2026-05-02')).toBe('05/02/2026')
    setDayStyleBlock('plain')
    setRegionFormatBlock('auto')
  })

  it('is on the phone too, and not on a small plain table or where it is not wanted', () => {
    layoutOf.isPhone = true
    draw()
    expect(save().lines).toHaveLength(5)
    layoutOf.isPhone = false
    for (const more of [{ tools: undefined }, { exports: false }]) {
      cleanup()
      draw(more)
      expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    }
  })

  it('takes a long table at once: a share sheet opens only straight from the press', () => {
    draw({ rows: Array.from({ length: 20_000 }, (_, at) => ({ id: `p${at}`, bed: 'North', day: '2026-01-01', kg: at })) })
    expect(save().lines).toHaveLength(20_001)
  })
})
