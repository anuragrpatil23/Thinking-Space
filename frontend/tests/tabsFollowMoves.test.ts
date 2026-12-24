// @vitest-environment jsdom
// An app tab behind the one in front, with a file open that is renamed or moved.
import { expect, it } from 'vitest'
import { reduceWorkspaceTabsBlock, type WorkspaceTabsState } from '@/components/lego_blocks/units/workspaceTabsStateBlock'

const state = {
  workspaceTabs: [
    { id: 'front', route: '/thinking-space?file=in%2Fa.md', label: 'a.md' },
    { id: 'behind', route: '/thinking-space?file=in%2Fa+b.md', label: 'a b.md' },
    { id: 'other', route: '/new-thought', label: 'New Note' },
  ],
  activeWorkspaceTabId: 'front', persistentThinkingSpaceTabIds: [], keptRouteByTabId: {},
  persistentRouteMounts: { newThought: false, thinkingSpace: true },
} as WorkspaceTabsState

it('opens it at its new place, under its new name', () => {
  const { workspaceTabs } = reduceWorkspaceTabsBlock(state, { type: 'followMovedFile', from: 'in', to: 'out & about' })
  expect(new URL(workspaceTabs[1].route, 'https://x').searchParams.get('file')).toBe('out & about/a b.md')
  expect(workspaceTabs[1].label).toBeUndefined()
  expect(workspaceTabs[0]).toBe(state.workspaceTabs[0]) // by the window's address
  expect(workspaceTabs[2]).toBe(state.workspaceTabs[2])
})

it('changes nothing when another file moves', () => {
  expect(reduceWorkspaceTabsBlock(state, { type: 'followMovedFile', from: 'x.md', to: 'y.md' })).toBe(state)
})
