// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CommandPaletteOrch, { type CommandItem } from '@/components/orchestrators/CommandPaletteOrch'

const loads = vi.hoisted(() => ({ plants: vi.fn(), hidden: vi.fn(), broken: vi.fn(), page: vi.fn() }))
vi.mock('@/components/lego_blocks/units/personalTabsBlock', () => ({
  PERSONAL_TABS_BLOCK: [
    { id: 'broken', label: 'Broken', load: loads.page, find: loads.broken },
    { id: 'plants', label: 'Plants', load: loads.page, find: loads.plants },
    { id: 'hidden', label: 'Hidden', load: loads.page, find: loads.hidden },
    { id: 'plain', label: 'Plain', load: loads.page },
  ],
}))
vi.mock('@/services/orchestrators/vaultSearchOrch', () => ({
  listRecentVaultFilesOrch: async () => Array.from({ length: 9 }, (_, n) => ({ path: `log/day ${n}.md`, mtime: 9 - n })),
  onVaultSearchStaleOrch: () => () => undefined,
  searchVaultOrch: async (query: string) => (query === 'water' ? { total: 1, hits: [{ path: 'log/Monday.md', kind: 'file', score: 10, reason: 'content' }] } : { total: 2, hits: [
    { path: 'garden/fern.md', kind: 'file', score: 95, reason: 'name' },
    { path: 'personal-tabs/plants/plants/fern-1.md', kind: 'file', score: 95, reason: 'name' },
  ] }),
}))
vi.mock('@/services/orchestrators/searchLinesOrch', () => ({
  readSearchLinesOrch: async () => new Map([['log/Monday.md', { text: 'Gave the ferns water', words: ['water'] }]]),
}))

const commands: CommandItem[] = [
  { to: '/', label: 'Home', group: 'Core' },
  { to: '/tab/broken', label: 'Broken', group: 'Core' },
  { to: '/tab/plants', label: 'My plants', group: 'Core' },
]
const Where = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output> }
const none = (): string[] => []
const same = (route: string) => route
const show = (openCount: number, phone = false, visits = none) => (
  <MemoryRouter>
    <CommandPaletteOrch open openCount={openCount} onClose={vi.fn()} commands={commands} currentRoute="/" getRecentVisits={visits} resolveRoute={same} vaultReady topPadding={0} bottomPadding={0} phone={phone} asSheet={false} />
    <Where />
  </MemoryRouter>
)
const type = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  loads.broken.mockRejectedValue(new Error('no'))
  loads.plants.mockResolvedValue({ default: async () => ({ items: [{ title: 'Fern', description: 'Kitchen', place: { id: 'fern-1' } }], recordFolders: ['personal-tabs/plants/plants'] }) })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('finds what a tab holds, once, and opens it in its place, without loading the tab', async () => {
  render(show(1))
  expect(loads.plants).not.toHaveBeenCalled()
  type('fer')
  type('fern')
  const thing = await screen.findByText('Fern')
  // The name the person gave the tab.
  expect(screen.getByText('My plants')).toBeTruthy()
  await screen.findByText('garden')
  expect(screen.queryByText('fern-1')).toBeNull()
  fireEvent.click(thing)
  expect(screen.getByRole('status').textContent).toBe(`/tab/plants?${new URLSearchParams({ place: '{"id":"fern-1"}' })}`)
  expect(loads.plants).toHaveBeenCalledTimes(1)
  expect(loads.hidden).not.toHaveBeenCalled()
  expect(loads.page).not.toHaveBeenCalled()
})

it('shows the line of a note that was found by the words inside it', async () => {
  render(show(1))
  type('water')
  const word = await screen.findByText('water')
  expect(word.className).toContain('font-semibold')
  expect(screen.getByRole('option').textContent).toBe('Mondaylog · Gave the ferns water')
})

it('reads again each time it is opened', async () => {
  const { rerender } = render(show(1))
  type('fern')
  await waitFor(() => expect(loads.plants).toHaveBeenCalledTimes(1))
  type('')
  type('fern')
  expect(loads.plants).toHaveBeenCalledTimes(1)
  rerender(show(2))
  type('fern')
  await waitFor(() => expect(loads.plants).toHaveBeenCalledTimes(2))
})

it('on a phone shows the files you had last before anything is typed, and no pages', async () => {
  render(show(1, true, () => ['/', '/thinking-space?file=garden%2Ffern.md']))
  await screen.findByText('day 2')
  expect(screen.getAllByRole('option').map(row => row.textContent)).toEqual(['ferngardenRecent', ...Array.from({ length: 9 }, (_, n) => `day ${n}log`)])
})

it('on a phone it is the whole screen, with a Cancel; elsewhere Escape is its way out', async () => {
  const { rerender } = render(show(1, true))
  expect(screen.getByRole('dialog', { name: 'Quick search' }).hasAttribute('data-ltm-sheet')).toBe(true)
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  rerender(show(1))
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Quick search' }).hasAttribute('data-ltm-sheet')).toBe(false)
})
