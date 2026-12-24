// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { rehypeTrimBlockWhitespaceBlock } from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { noteTextNodesBlock } from '@/components/lego_blocks/units/noteTextBlock'
import { NoteTableBlock } from '@/components/lego_blocks/units/ui/NoteTableBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
import { noteTableColumnBlock, noteTableValueBlock } from '@/services/lego_blocks/units/noteTableBlock'
// Loaded with the test, so that no wait is for the code.
import '@/components/lego_blocks/units/ui/NoteDataTableBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up beds, nothing of anyone's.
const SMALL = [
  'Before.', '',
  '| Plant | Bed | Cost |',
  '| --- | :-: | ---: |',
  '| **Kale** | [North](https://example.org) | $15 |',
  '| Tomato `x` |  | $1,042 |',
  '| Basil | Glass | $9 |',
  '', 'After.',
].join('\n')
const LONG = ['| Plant | Cost |', '| --- | ---: |', ...Array.from({ length: 14 }, (_, at) => `| Plant ${at} | $${(at * 5) % 14} |`)].join('\n')
const HUGE = ['| A | B |', '| --- | --- |', ...Array.from({ length: 2_600 }, (_, at) => `| ${at} | b |`)].join('\n')
const PLAIN = {}
const TABLES = { table: NoteTableBlock }
const note = (text: string, isPlain = false) => (
  <div data-testid="note">
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeTrimBlockWhitespaceBlock as never]} components={isPlain ? PLAIN : TABLES}>{text}</ReactMarkdown>
  </div>
)
const root = () => screen.getByTestId('note')
const isShared = () => root().querySelector('table[data-shared-table]') !== null
const shown = () => untilDrawnBlock(() => expect(isShared()).toBe(true))
const words = () => noteTextNodesBlock(root()).map(node => node.data)
const names = () => [...root().querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)
const cell = (line: number, column: number) => root().querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const wordsBefore = (text: string) => { render(note(text, true)); const before = words(); cleanup(); return before }

describe('a table in a note', () => {
  it('sorts by the amount, keeps what the cells draw, and has the same words in the same order', async () => {
    const before = wordsBefore(SMALL)
    render(note(SMALL))
    await shown()
    expect(words()).toEqual(before)
    expect(root().querySelector('td strong')?.textContent).toBe('Kale')
    expect(root().querySelector('td a')?.getAttribute('href')).toBe('https://example.org')
    expect(root().querySelector('td code')?.textContent).toBe('x')
    expect(root().querySelector('[data-table-tools]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cost' }))
    expect(names()).toEqual(['Basil', 'Kale', 'Tomato x'])
    // A highlight is found by its place in the file, not on the screen.
    expect(words()).toEqual(before)
  })

  it('has its tools from 12 rows on, and what they say is not part of the note', async () => {
    const before = wordsBefore(LONG)
    render(note(LONG))
    await shown()
    expect(root().querySelector('.ltm-table-tab')?.textContent).toContain('14 rows')
    expect(words()).toEqual(before)
    // Cmd+F stays the note's.
    expect(fireEvent.keyDown(screen.getByRole('group', { name: /^Table\./ }), { key: 'f', metaKey: true })).toBe(true)
    expect(screen.queryByPlaceholderText('Find in the table')).toBeNull()
  })

  it('leaves a drag within a cell to its words; into another cell it selects cells', async () => {
    render(note(SMALL))
    await shown()
    const box = screen.getByRole('group', { name: /^Table\./ })
    fireEvent.pointerDown(cell(0, 0), { button: 0 })
    fireEvent.pointerMove(cell(0, 0))
    expect(box.hasAttribute('data-selecting')).toBe(false)
    expect(document.activeElement).not.toBe(box)
    fireEvent.pointerMove(cell(1, 0))
    expect(box.hasAttribute('data-selecting')).toBe(true)
    fireEvent.pointerUp(cell(1, 0))
    const data: Record<string, string> = {}
    fireEvent.copy(box, { clipboardData: { setData: (kind: string, value: string) => { data[kind] = value } } })
    expect(data['text/plain']).toBe('Kale\nTomato x')
  })

  it('sorts by a click on a heading or by Enter, not by the click that ends a selection of its words', async () => {
    render(note(SMALL))
    await shown()
    const cost = screen.getByRole('button', { name: 'Cost' })
    window.getSelection()!.selectAllChildren(cost)
    fireEvent.click(cost)
    expect(names()).toEqual(['Kale', 'Tomato x', 'Basil'])
    window.getSelection()!.removeAllRanges()
    fireEvent.keyDown(cost, { key: 'Enter' })
    expect(names()).toEqual(['Basil', 'Kale', 'Tomato x'])
  })

  it('stays as it was on a phone, and when it is very large', () => {
    layoutOf.isPhone = true
    render(note(SMALL))
    expect(isShared()).toBe(false)
    cleanup()
    layoutOf.isPhone = false
    render(note(HUGE))
    expect(isShared()).toBe(false)
    expect(root().querySelectorAll('tbody tr')).toHaveLength(2_600)
  })
})

describe('what a column of a note holds', () => {
  const read = (cells: string[]) => {
    const column = noteTableColumnBlock(cells)
    return { ...column, values: cells.map(one => noteTableValueBlock(one, column)) }
  }

  it('takes figures of one unit as amounts, and writes a total the same way', () => {
    const money = read(['$1,204.50', '-$3', '—', ''])
    expect(money.values).toEqual([1204.5, -3, null, null])
    expect(money.formatValue!(1201.5)).toBe('$1,201.50')
    expect(read(['4.5 kg', '3 kg']).formatValue!(7.5)).toBe('7.5 kg')
    expect(read(['12%', '8%']).values).toEqual([12, 8])
  })

  it('leaves words, mixed units, years and codes as words', () => {
    const columns = [['$3', '£4'], ['3 kg', '4 lb'], ['2025', '2026'], ['007', '012'], ['about 3', '4'], ['~$224B', '$3B'], ['', '-']]
    for (const cells of columns) expect(read(cells).isFigure).toBe(false)
  })
})
