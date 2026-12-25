// @vitest-environment jsdom
// What VoiceOver hears of a change that is only seen otherwise, and the keyboard's way to what a drag does.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { RssSourceFilterBlock } from '@/components/lego_blocks/integrations/RssDayListBlock'
import RssReadingBarBlock, { type RssReadingRemovalBlock } from '@/components/lego_blocks/integrations/RssReadingBarBlock'
import NoteFindBarBlock from '@/components/lego_blocks/units/NoteFindBarBlock'
import RssTimelineCardBlock from '@/components/lego_blocks/units/RssTimelineCardBlock'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { CheckboxBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { DataTableBlock } from '@/kit/UIKit'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }) })
afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-keyboard-nav'); localStorage.clear(); vi.unstubAllGlobals() })
const said = () => screen.getAllByRole('status').map(one => one.textContent).join('')

it('says once that a note could not be saved, and that it could again, and nothing at each pause', () => {
  const line = (status: 'saving' | 'saved' | 'failed' | 'pending') => <SaveStatusBlock status={status} onSaveNow={() => undefined} />
  const { rerender } = render(line('saved'))
  for (const status of ['pending', 'saving', 'saved'] as const) { rerender(line(status)); expect(said()).toBe('') }
  rerender(line('failed'))
  expect(said()).toMatch(/^Not saved/)
  rerender(line('saving'))
  expect(said()).toMatch(/^Not saved/)
  rerender(line('saved'))
  expect(said()).toMatch(/^Saved/)
  rerender(line('pending'))
  expect(said()).toBe('')
})

it('says which match of how many, not a fraction', () => {
  const bar = (count: number | null, current: number) => <NoteFindBarBlock value="tide" onChange={() => undefined} count={count} current={current} onStep={() => undefined} onClose={() => undefined} />
  const { rerender } = render(bar(null, -1))
  expect(said()).toBe('')
  rerender(bar(7, 2))
  expect(said()).toBe('3 of 7')
  rerender(bar(0, -1))
  expect(said()).toBe('no matches')
})

it('moves and widens a table\u2019s column from its menu, which stays open and says what came of it', () => {
  const columns = ['Bed', 'Share', 'Harvest'].map(header => ({ key: header, header, cell: () => header }))
  render(<DataTableBlock rows={[{ id: 1 }]} columns={columns} rowKey={row => String(row.id)} />)
  // Heard at every cell: the column's name, without what its arrow opens.
  expect(screen.getByRole('columnheader', { name: 'Harvest' })).toBeTruthy()
  const headings = () => screen.getAllByRole('columnheader').map(cell => cell.textContent)
  fireEvent.click(screen.getByRole('button', { name: /^Harvest: sort/ }))
  const menu = () => within(screen.getByRole('dialog'))
  const step = (name: string) => act(() => { fireEvent.click(menu().getByRole('button', { name })) })
  expect(menu().getByText('3 of 3')).toBeTruthy()
  expect(menu().getByRole('button', { name: 'Move right' }).getAttribute('aria-disabled')).toBe('true')
  step('Move left')
  expect(headings()).toEqual(['Bed', 'Harvest', 'Share'])
  expect(menu().getByText('2 of 3')).toBeTruthy()
  step('Move left') // the first one stays where it is
  expect(headings()).toEqual(['Bed', 'Harvest', 'Share'])
  step('Move right')
  expect(headings()).toEqual(['Bed', 'Share', 'Harvest'])
  step('Wider')
  const wide = () => Number(within(menu().getByRole('group', { name: 'Width' })).getByRole('status').textContent)
  const width = wide()
  step('Wider')
  expect(wide()).toBe(width + 20)
  step('Narrower')
  expect(wide()).toBe(width)
})

it('puts a notice into a place that was there before it, which is what makes it heard', () => {
  render(<TabNoticeHostBlock />)
  const place = document.querySelector('[aria-live="polite"]')!
  expect(place.textContent).toBe('')
  act(() => { showTabNoticeBlock({ text: 'Moved to Notes' }) })
  expect(place.textContent).toContain('Moved to Notes')
  expect(place.isConnected).toBe(true)
})

it('keeps a notice while the focus is on its Undo, and lets it go afterwards', () => {
  vi.useFakeTimers()
  try {
    render(<TabNoticeHostBlock />)
    act(() => { showTabNoticeBlock({ text: 'Deleted Milk', action: { label: 'Undo', onClick: () => undefined }, durationMs: 5000 }) })
    screen.getByRole('button', { name: 'Undo' }).focus()
    act(() => { vi.advanceTimersByTime(9000) })
    expect(screen.queryByText('Deleted Milk')).toBeTruthy()
    screen.getByRole('button', { name: 'Undo' }).blur()
    act(() => { vi.advanceTimersByTime(2500) })
    expect(screen.queryByText('Deleted Milk')).toBeNull()
  } finally { vi.useRealTimers() }
})

it('names a story on the timeline by its title, and each of its buttons by the story it is of', () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  const nothing = () => undefined
  const item = { id: 'a', feedId: 'f', title: 'Slack water, timed', description: 'Eleven minutes on a spring tide. '.repeat(12), link: 'https://example.org/a' } as RssFeedItemBlock
  render(<MemoryRouter><RssTimelineCardBlock item={item} feedTitle="Measure" registerNode={nothing} selectionMode={false} selected={false} onSelect={nothing} onOpen={nothing} onViewed={nothing} onMarkRead={nothing} onUnmarkRead={nothing} autoViewSuppressed onToggleSaved={nothing} /></MemoryRouter>)
  const story = within(screen.getByRole('article', { name: 'Slack water, timed' }))
  expect(story.getByRole('button', { name: 'Slack water, timed' }).getAttribute('aria-describedby')?.split(' ').map(id => document.getElementById(id)?.textContent).join(' ')).toMatch(/Measure.*Eleven minutes/)
  for (const name of ['Show more', 'Mark read', 'Save article']) story.getByRole('button', { name: `${name}: Slack water, timed` })
})

it('takes the focus into the list of sources, and gives it back at Escape', async () => {
  render(<RssSourceFilterBlock options={[{ feedId: 'm', title: 'Measure' }]} chosen={[]} onChange={() => undefined} />)
  const chip = screen.getByRole('button', { name: 'All sources' })
  chip.focus()
  document.documentElement.setAttribute('data-keyboard-nav', '')
  fireEvent.click(chip, { detail: 0 })
  const list = screen.getByRole('dialog', { name: 'Show sources' })
  await waitFor(() => expect(list.contains(document.activeElement)).toBe(true))
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await waitFor(() => expect(document.activeElement).toBe(chip))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('hands the focus from "Remove read articles" to Cancel, and back', () => {
  const nothing = () => undefined
  const bar = (removal: RssReadingRemovalBlock | null) => (
    <RssReadingBarBlock readableTab="readable" onChooseReadableTab={nothing} unreadOnly onToggleUnreadOnly={nothing} byTheme={null} onToggleByTheme={nothing} sourcePicker={null}
      anythingOpen viewMode="compact" onToggleViewMode={nothing} onMarkAllRead={nothing} onStartRemoval={nothing} refreshing={false} onRefresh={nothing} removal={removal} />
  )
  document.documentElement.setAttribute('data-keyboard-nav', '')
  const { rerender } = render(bar(null))
  screen.getByRole('button', { name: 'Remove read articles' }).focus()
  rerender(bar({ picked: 0, any: true, onConfirm: nothing, onCancel: nothing }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  rerender(bar(null))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove read articles' }))
})

it('names a tick box by the words beside it', () => {
  render(<CheckboxBlock label="Watered today" checked={false} onChange={() => undefined} />)
  expect(screen.getByRole('checkbox', { name: 'Watered today' })).toBeTruthy()
})
