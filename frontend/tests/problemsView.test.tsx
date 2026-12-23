// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
import ClosedUnexpectedlyBlock from '@/components/lego_blocks/units/ClosedUnexpectedlyBlock'
import { ProblemsSettingsBlock } from '@/components/lego_blocks/integrations/ProblemsSettingsBlock'

type Win = { electronAPI?: unknown; __closedUnexpectedly?: string }
const win = window as unknown as Win
afterEach(() => { cleanup(); delete win.electronAPI; delete win.__closedUnexpectedly })
const Where = () => { const { pathname, search } = useLocation(); return <p>at {pathname}{search}</p> }
const line = () => render(<MemoryRouter><ClosedUnexpectedlyBlock /><Where /></MemoryRouter>)

it('says once that the app closed unexpectedly, and leads to the report', () => {
  win.__closedUnexpectedly = 'app'
  line()
  fireEvent.click(screen.getByRole('button', { name: 'Show report' }))
  expect(screen.getByText('at /settings?tab=about')).toBeTruthy()
  expect(screen.queryByText(/unexpectedly/)).toBeNull()
  cleanup(); line()
  expect(screen.queryByText(/unexpectedly/)).toBeNull()
})

it('hears it when main says so after the page is drawn, and can be put away', () => {
  line()
  act(() => { win.__closedUnexpectedly = 'page'; window.dispatchEvent(new Event('app:closed-unexpectedly')) })
  expect(screen.getByText(/window stopped unexpectedly/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
  expect(screen.queryByText(/unexpectedly/)).toBeNull()
})

it('shows the latest problems with a copy, and nothing at all where no log is kept', async () => {
  const { container } = render(<ProblemsSettingsBlock />)
  expect(container.textContent).toBe('')
  cleanup()
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as object, { clipboard: { writeText } }))
  win.electronAPI = { debugPerformanceSnapshot: async () => ({ problems: [{ name: 'crash.txt', kind: 'app', at: '2026-12-23T14:03:11', title: 'It closed unexpectedly', text: 'Why: SIGSEGV' }] }) }
  render(<ProblemsSettingsBlock />)
  fireEvent.click(await untilDrawnBlock(() => screen.getByRole('button', { name: /It closed unexpectedly/ })))
  fireEvent.click(screen.getByRole('button', { name: 'Copy report' }))
  await untilDrawnBlock(() => expect(writeText).toHaveBeenCalledWith('Why: SIGSEGV'))
  vi.unstubAllGlobals()
})
