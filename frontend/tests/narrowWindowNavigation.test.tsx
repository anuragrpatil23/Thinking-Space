// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, type ComponentProps } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AppTopBarBlock from '@/components/lego_blocks/integrations/AppTopBarBlock'

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const setDrawerOpen = vi.fn()
const bar = (props: Partial<ComponentProps<typeof AppTopBarBlock>>) => render(<MemoryRouter><AppTopBarBlock {...{
  capacitorMenuSidebarChromeButtons: [], inlineSidebarChromeButtons: [], leftAlignedSidebarChromeButtons: [], workspaceTabItems: [],
  navigationHistory: { canGoBack: false, canGoForward: false, goBack: vi.fn(), goForward: vi.fn(), backEntries: [] },
  placeLabelByPath: new Map(), googleWorkspaceChromeLeftOffsetPx: 88, sidebarToggleLeftMarginPx: 8,
  topChromeLeftContentRef: createRef(), topChromeMenuRef: createRef(), syncToolsRef: createRef(), syncToggleButtonRef: createRef(),
  setDrawerOpen, debugUnreadCount: 0, useNativeTopChrome: false, phoneMode: false,
  ...props,
} as unknown as ComponentProps<typeof AppTopBarBlock>} /></MemoryRouter>)

it('in a narrow window the button for the navigation stands first in the bar, clear of the window’s own buttons', () => {
  bar({ showNavigationButton: true })
  const button = within(screen.getByRole('banner')).getAllByRole('button')[0]
  expect(button.getAttribute('aria-label')).toBe('Open navigation')
  expect(button.style.marginLeft).toBe('88px')
  fireEvent.click(button)
  expect(setDrawerOpen).toHaveBeenCalledWith(true)
})

it('beside the rail there is none, and Back takes the margin', () => {
  bar({ showNavigationButton: false })
  expect(screen.queryByRole('button', { name: 'Open navigation' })).toBeNull()
  expect((document.querySelector('[data-ltm-nav-history]')!.parentElement as HTMLElement).style.marginLeft).toBe('88px')
})
