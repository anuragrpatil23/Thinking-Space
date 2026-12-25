// @vitest-environment jsdom
// On the iPhone a tab's list lies over its page, which stays loaded. The page has to know that it is not seen.
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { useDarkTopBlock } from '@/components/lego_blocks/hooks/shared/useDarkTopBlock'
import type { WorkspaceShellStateBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { getTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

afterEach(cleanup)
function DarkPage() { useDarkTopBlock(true); return <p>Photos</p> }
const tab = (phoneListMode: boolean, isTabInFront = true) => (
  <RouteActivityProviderBlock active={isTabInFront}>
    <WorkspaceShellBlock shell={{ phoneListMode, phoneDetailMode: !phoneListMode, collapsed: false } as WorkspaceShellStateBlock} sidebar={<p>List</p>}><DarkPage /></WorkspaceShellBlock>
  </RouteActivityProviderBlock>
)

it('a page under its list lets go of the clock and the dock, and has them again when it is shown', () => {
  const { rerender } = render(tab(true))
  expect(getTopChromeAppearanceBlock().dark).toBe(false)
  rerender(tab(false))
  expect(getTopChromeAppearanceBlock().dark).toBe(true)
  rerender(tab(true))
  expect(getTopChromeAppearanceBlock().dark).toBe(false)
  rerender(tab(false))
  rerender(tab(false, false))
  expect(getTopChromeAppearanceBlock().dark).toBe(false)
})
