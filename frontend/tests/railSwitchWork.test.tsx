// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import AppDesktopRailBlock from '@/components/lego_blocks/integrations/AppDesktopRailBlock'
import type { NavItem } from '@/components/lego_blocks/units/appShellPartsBlock'
import type { NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'

// A switch of place draws the shell two or three times. The rail (about 190 components, most of them
// tooltips) was drawn with it each time, though only the active mark moved (2026-12-24). This counts
// the draws of its icons: none may be drawn again.

const draws: Record<string, number> = {}
const item = (to: string, label: string, more: Partial<NavItem> = {}): NavItem => ({
  to,
  label,
  icon: (() => { draws[label] = (draws[label] ?? 0) + 1; return <svg /> }) as unknown as NavItem['icon'],
  ...more,
})
const PAGES = [item('/thinking-space', 'Space'), item('/reading', 'Reading', { activePaths: ['/textbooks'] })]
const LOWER = [item('/vault-graph', 'Graph')]
const UTILITY = [item('/settings', 'Settings')]
const PREFS = { order: [], hidden: [], homePosition: 'bottom' } as unknown as NavRailPrefsBlock
const nothing = () => {}
const dropAt = () => nothing
const sameRoute = (route: string) => route
const hint = (digit: number) => ` (${digit})`

let go: NavigateFunction
let drawShell: () => void

function Shell() {
  go = useNavigate()
  useLocation() // as App.tsx does: every switch draws the shell
  const [, setCount] = useState(0)
  drawShell = () => setCount(count => count + 1)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const dragged = useRef<string | null>(null)
  const suppress = useRef(false)
  return (
    <AppDesktopRailBlock
      allowHomeRailDrop={nothing}
      cancelRailLongPress={nothing}
      clearRailDraggedId={nothing}
      compactNav={false}
      dropHomeRailAt={dropAt}
      navRailPrefs={PREFS}
      primaryNavItems={PAGES}
      railDraggedIdRef={dragged}
      railEditMode={editing}
      railMenu={menu}
      resolveWorkspaceNavigationRoute={sameRoute}
      setRailEditMode={setEditing}
      setRailMenu={setMenu}
      shortcutHint={hint}
      startRailLongPress={nothing}
      suppressRailExitClickRef={suppress}
      lowerNavItems={LOWER}
      utilityNavItems={UTILITY}
    />
  )
}

const active = () => screen.getAllByRole('link').filter(link => link.getAttribute('aria-current') === 'page').map(link => link.getAttribute('aria-label'))

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the rail on a switch of place', () => {
  it('moves the active mark and draws no item again', () => {
    render(<MemoryRouter initialEntries={['/']}><Shell /></MemoryRouter>)
    expect(active()).toEqual(['Home'])
    const before = { ...draws }
    for (const [to, label] of [['/thinking-space', 'Space'], ['/textbooks', 'Reading'], ['/vault-graph', 'Graph'], ['/settings', 'Settings'], ['/home-canvas', 'Home']]) {
      act(() => { void go(to) })
      act(() => drawShell())
      expect(active()).toEqual([label])
    }
    expect(draws).toEqual(before)
  })
})
