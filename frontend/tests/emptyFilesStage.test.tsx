// @vitest-environment jsdom
// The files page with nothing open: the iPad shows the last notes, the Mac says what to do.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setAppReportBlock } from '@/services/lego_blocks/units/appReportsBlock'
import EmptyFilesStageBlock from '@/components/lego_blocks/integrations/EmptyFilesStageBlock'

const read = vi.hoisted(() => ({ notes: [] as { path: string; title: string; changedAt: number; excerpt: string }[], asked: 0 }))
vi.mock('@/services/orchestrators/latestNotesOrch', () => ({ readLatestNotesOrch: async () => { read.asked += 1; return read.notes } }))
beforeEach(() => setAppReportBlock({ indexWasRead: true }))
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

it('while the index is read for the first time it says no word that goes away again', async () => {
  setAppReportBlock({ indexWasRead: false })
  render(<EmptyFilesStageBlock onIos onOpenFile={() => {}} />)
  await act(async () => {})
  expect(read.asked).toBe(1)
  expect(screen.queryByText('Open a file to start')).toBeNull()
  read.notes = [{ path: 'beans.md', title: 'beans', changedAt: Date.now(), excerpt: '' }]
  const seen: boolean[] = []
  const watch = new MutationObserver(() => seen.push(Boolean(screen.queryByText('Open a file to start'))))
  watch.observe(document.body, { childList: true, subtree: true })
  act(() => setAppReportBlock({ indexWasRead: true }))
  expect(await screen.findByRole('button', { name: /beans/ })).toBeTruthy()
  watch.disconnect()
  expect(seen).not.toContain(true)
})

it('the Mac keeps its words and reads no notes for it', () => {
  render(<EmptyFilesStageBlock onIos={false} onOpenFile={() => {}} />)
  expect(screen.getByText('Open a file to start')).toBeTruthy()
  expect(read.asked).toBe(0)
})
