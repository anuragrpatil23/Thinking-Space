// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('@/components/lego_blocks/units/personalTabsBlock', () => ({
  PERSONAL_TABS_BLOCK: [{ id: 'kept', label: 'Kept', keepMounted: true }, { id: 'plain', label: 'Plain' }],
}))

import { useWorkspaceTabsOrch } from '@/components/orchestrators/useWorkspaceTabsOrch'
import { getWindowContextBlock } from '@/services/lego_blocks/units/windowContextBlock'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(cleanup)

it('remembers where a tab that stays loaded was left, and only such a tab', () => {
  const windowContext = getWindowContextBlock()
  const at = (route: string) => {
    const [pathname, search = ''] = route.split('?')
    return { windowContext, location: { pathname, search: search && `?${search}` }, currentRoute: route, routeLabelByPath: new Map<string, string>() }
  }
  const { result, rerender } = renderHook(useWorkspaceTabsOrch, { initialProps: at('/tab/kept?project=a'), wrapper: MemoryRouter })
  rerender(at('/tab/kept?project=b'))
  rerender(at('/tab/plain?x=1'))
  rerender(at('/settings'))
  expect(result.current.keptTabRoutes).toEqual({ '/tab/kept': '/tab/kept?project=b' })
  expect(result.current.persistentRouteMounts.keptTabs).toEqual(['/tab/kept'])
})
