// @vitest-environment jsdom
// The files page with nothing open: the iPad shows the last notes, the Mac says what to do.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import EmptyFilesStageBlock from '@/components/lego_blocks/integrations/EmptyFilesStageBlock'

const read = vi.hoisted(() => ({ notes: [] as { path: string; title: string; changedAt: number; excerpt: string }[], asked: 0 }))
vi.mock('@/services/orchestrators/latestNotesOrch', () => ({ readLatestNotesOrch: async () => { read.asked += 1; return read.notes } }))
afterEach(() => { cleanup(); read.notes = []; read.asked = 0 })

it('the iPad opens one of the last notes with one touch', async () => {
  read.notes = [{ path: 'Projects/Garden/beans.md', title: 'beans', changedAt: Date.now(), excerpt: 'Rows by the wall' }]
  const onOpenFile = vi.fn()
  render(<EmptyFilesStageBlock onIos onOpenFile={onOpenFile} />)
  fireEvent.click(await screen.findByRole('button', { name: /beans/ }))
  expect(onOpenFile).toHaveBeenCalledWith('Projects/Garden/beans.md')
  expect(screen.queryByText('Open a file to start')).toBeNull()
})

it('with no notes yet it says what to do', async () => {
  render(<EmptyFilesStageBlock onIos onOpenFile={() => {}} />)
  expect(await screen.findByText('Open a file to start')).toBeTruthy()
})

it('the Mac keeps its words and reads no notes for it', () => {
  render(<EmptyFilesStageBlock onIos={false} onOpenFile={() => {}} />)
  expect(screen.getByText('Open a file to start')).toBeTruthy()
  expect(read.asked).toBe(0)
})
