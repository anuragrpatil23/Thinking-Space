// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Where a new note goes, on a phone: a project, a folder used before, the tree, or a search.

vi.mock('@/components/lego_blocks/hooks/useVaultFolderPathsBlock', () => ({ useVaultFolderPathsBlock: () => ({ folders: ['b/thoughts/old', 'a/thoughts', 'a/thoughts/new', 'z'] }) }))
vi.mock('@/components/lego_blocks/integrations/FolderTreePickerBlock', () => ({ default: ({ onChange }: { onChange: (path: string) => void }) => <button onClick={() => onChange('from/tree')}>tree</button> }))
const { default: DestinationPickerSheetBlock } = await import('@/components/lego_blocks/integrations/DestinationPickerSheetBlock')

const given = { onChange: vi.fn(), onClose: vi.fn(), onSelectProject: vi.fn() }
const show = () => render(<DestinationPickerSheetBlock value="a/thoughts" activeProjectKey="garden" projectDestinations={[{ key: 'garden', name: 'Garden', segments: ['a'] } as never]} mostUsedDestinations={[{ path: 'z', count: 4 }]} recentDestinations={['a/thoughts']} {...given} />)
const field = () => screen.getByLabelText('Search folders') as HTMLInputElement
beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

it('a project sets its half and stays; a folder sets all and closes; the tree stays', () => {
  show()
  fireEvent.click(screen.getByText('Garden'))
  expect(given.onSelectProject).toHaveBeenCalledWith('garden')
  fireEvent.click(screen.getByText('tree'))
  expect([given.onChange.mock.calls, given.onClose.mock.calls.length]).toEqual([[['from/tree']], 0])
  fireEvent.click(screen.getByText('4'))
  expect([given.onChange.mock.lastCall, given.onClose.mock.calls.length]).toEqual([['z'], 1])
  // the chosen project and the folder it is in now carry the tick
  expect(document.querySelectorAll('.lucide-check').length).toBe(2)
})

it('finds the folders nearest the top first; Escape clears, then closes', () => {
  show()
  fireEvent.change(field(), { target: { value: ' THOUGHTS ' } })
  expect(screen.getByText('3 matches')).toBeTruthy()
  expect([...document.querySelectorAll('.font-mono')].map(one => one.textContent)).toEqual(['a/thoughts', 'a/thoughts/new', 'b/thoughts/old'])
  fireEvent.change(field(), { target: { value: 'nowhere' } })
  expect(screen.getByText('No folder matches “nowhere”.')).toBeTruthy()
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect([field().value, given.onClose.mock.calls.length]).toEqual(['', 0])
  fireEvent.keyDown(field(), { key: 'Escape' })
  expect(given.onClose).toHaveBeenCalledTimes(1)
})
