// @vitest-environment jsdom
// A spreadsheet as the paper behind a figure, opened at its sheet and row.
import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import MadeOfPapersBlock from '@/components/lego_blocks/integrations/MadeOfPapersBlock'
import { sheetPaperBlock } from '@/services/lego_blocks/units/sheetPaperBlock'

const read = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/tabDocumentsOrch', () => ({ readTabSheetOrch: read }))
afterEach(() => read.mockReset())

const SLIPS = { name: 'Slips', rows: [['Day', 'Bed', 'Pounds'], ['2026-06-21', 'Pots', 3], ['2026-07-19', 'Pots', 6]] }
const PLAN = { name: 'Plan', rows: [['Garden plan', null], [null, 4]] }

it('takes the first row as headings only when it names every column, and counts rows as the file does', () => {
  const slips = sheetPaperBlock([SLIPS, PLAN], { row: 3 })
  expect(slips.columns).toEqual([{ name: 'Day', isNumber: false }, { name: 'Bed', isNumber: false }, { name: 'Pounds', isNumber: true }])
  expect([slips.at, slips.rows[slips.at].row]).toEqual([1, 3])
  const plan = sheetPaperBlock([SLIPS, PLAN], { sheet: 'Plan', row: 2 })
  expect([plan.columns!.map(one => one.name), plan.rows.length, plan.at]).toEqual([['A', 'B'], 2, 1])
})
it('says what is not there', () => {
  expect(sheetPaperBlock([SLIPS], { sheet: 'Tax' }).problem).toBe('It has no sheet named "Tax".')
  expect(sheetPaperBlock([SLIPS], { row: 9 })).toMatchObject({ at: -1, problem: 'The sheet has no row 9.' })
  expect(sheetPaperBlock([SLIPS], { row: 1 }).at).toBe(0)
})
it('shows the sheet with the row marked', async () => {
  read.mockResolvedValue({ sheets: [PLAN, SLIPS] })
  render(<MadeOfPapersBlock tab="garden" papers={[{ id: 'a', label: 'Slips of 2026', path: 'garden/slips.xlsx', sheet: 'Slips', row: 3 }]} />)
  expect((await screen.findByText('6')).closest('tr')!.className).not.toBe(screen.getByText('3', { selector: 'td:last-child, td:last-child *' }).closest('tr')!.className)
  expect(read).toHaveBeenCalledWith('garden', { path: 'garden/slips.xlsx' }, { passwords: 'saved' })
})
it('says why it cannot be shown', async () => {
  read.mockRejectedValue(new Error('Documents are read by the desktop app only.'))
  render(<MadeOfPapersBlock tab="garden" papers={[{ id: 'a', label: 'Slips', path: 'garden/slips.csv' }]} />)
  expect(await screen.findByText(/desktop app only/)).toBeTruthy()
})
