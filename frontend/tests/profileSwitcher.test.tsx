// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

const open = vi.hoisted(() => vi.fn())
const notice = vi.hoisted(() => vi.fn())
const profile = (id: string, name: string) => ({ id, name, icon: null, accentColor: null, openWindowCount: 0 })
vi.mock('@/services/lego_blocks/units/profileContextBlock', () => ({
  isWorkspaceProfilesSupportedBlock: () => true,
  listWorkspaceProfilesBlock: async () => [profile('a', 'Home'), profile('b', 'Work')],
  openWorkspaceProfileWindowBlock: open,
}))
vi.mock('@/components/lego_blocks/hooks/useWorkspaceProfileBlock', () => ({ useWorkspaceProfileBlock: () => profile('a', 'Home') }))
vi.mock('@/services/lego_blocks/units/tabNoticeBlock', () => ({ showTabErrorNoticeBlock: notice }))

import { TooltipProvider } from '@/components/lego_blocks/units/ui/tooltip'
import { ProfileSwitcherBlock } from '@/components/lego_blocks/integrations/ProfileSwitcherBlock'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const trigger = () => screen.getByLabelText('Profile: Home')
async function pickWork() {
  fireEvent.click(trigger())
  fireEvent.click(await screen.findByText('Work'))
}

it('the avatar shows a window coming, and the same profile is not opened twice meanwhile', async () => {
  let finish = () => {}
  open.mockImplementation(() => new Promise<void>(resolve => { finish = resolve }))
  render(<MemoryRouter><TooltipProvider><ProfileSwitcherBlock /></TooltipProvider></MemoryRouter>)
  await pickWork()
  expect(trigger().getAttribute('aria-busy')).toBe('true')
  await pickWork()
  expect(open).toHaveBeenCalledTimes(1)
  await act(async () => { finish() })
  expect(trigger().hasAttribute('aria-busy')).toBe(false)
})

it('a window that does not open says so', async () => {
  open.mockRejectedValue(new Error('no'))
  render(<MemoryRouter><TooltipProvider><ProfileSwitcherBlock /></TooltipProvider></MemoryRouter>)
  await pickWork()
  await vi.waitFor(() => expect(notice).toHaveBeenCalledWith('Work could not be opened', expect.any(Error)))
})

it('says whose circle it is, as every place in the rail does', async () => {
  render(<MemoryRouter><TooltipProvider delayDuration={0}><ProfileSwitcherBlock /></TooltipProvider></MemoryRouter>)
  fireEvent.keyDown(document.body, { key: 'Tab' })
  fireEvent.focus(trigger())
  expect((await screen.findByRole('tooltip')).textContent).toBe('Profile: Home')
})
