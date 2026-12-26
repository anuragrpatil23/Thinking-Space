// @vitest-environment jsdom
// The files page with nothing open: the Mac and the iPad say what to do.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import EmptyFilesStageBlock from '@/components/lego_blocks/integrations/EmptyFilesStageBlock'

const first = vi.hoisted(() => ({ isBefore: false, requested: [] as string[] }))
vi.mock('@/components/lego_blocks/hooks/shared/useBeforeFirstNoteBlock', () => ({ useBeforeFirstNoteBlock: () => first.isBefore }))
vi.mock('@/services/lego_blocks/units/appRequestsBlock', async original => ({ ...await original<object>(), requestAppBlock: (what: string) => { first.requested.push(what) } }))
afterEach(() => { cleanup(); first.isBefore = false; first.requested = [] })

it('says what to do', () => {
  render(<EmptyFilesStageBlock />)
  expect(screen.getByText('Open a file to start')).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
})

it('in an empty folder there is one button, and it begins a note', () => {
  first.isBefore = true
  render(<EmptyFilesStageBlock />)
  fireEvent.click(screen.getByRole('button', { name: 'Write your first note' }))
  expect(first.requested).toEqual(['new-note'])
  expect(screen.getAllByRole('button')).toHaveLength(1)
})

it('with the list out of sight it offers to show it and does not speak of a list that is not there', () => {
  const onShowList = vi.fn()
  render(<EmptyFilesStageBlock onShowList={onShowList} />)
  expect(screen.queryByText(/from the list/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Show files' }))
  expect(onShowList).toHaveBeenCalledTimes(1)
})
