import { describe, expect, it } from 'vitest'
import { getPlaceLabelBlock, getTabLabel, resolvePreferredSameRouteTabLabel } from '@/services/lego_blocks/integrations/workspaceTabsBlock'

const labels = new Map([['/feed', 'Feed'], ['/reading', 'Reading']])

describe('getPlaceLabelBlock names what is on screen', () => {
  it('names the Feed, not F9, when the Feed is shown inside F9', () => {
    expect(getPlaceLabelBlock('/webull?subtab=feed&rss=abc', labels, { feedAddress: '/webull?subtab=feed' })).toBe('Feed')
    expect(getPlaceLabelBlock('/tab/f9?subtab=feed', labels, { feedAddress: '/tab/f9?subtab=feed&show=page' })).toBe('Feed')
    expect(getPlaceLabelBlock('/webull?subtab=study', new Map([['/webull', 'Acme']]), { feedAddress: '/webull?subtab=feed' })).toBe('Acme')
  })
  it('names F9 while its list is shown over the Feed', () => {
    expect(getPlaceLabelBlock('/webull?subtab=feed', new Map([['/webull', 'Acme']]), { feedAddress: '/webull?subtab=feed', isListShown: true })).toBe('Acme')
  })
  it('names a note by its own name', () => {
    expect(getPlaceLabelBlock(`/thinking-space?file=${encodeURIComponent('notes/My plan.md')}`, labels)).toBe('My plan')
    expect(getPlaceLabelBlock(`/thinking-space?file=${encodeURIComponent('d/Sketch.excalidraw.md')}`, labels)).toBe('Sketch')
  })
  it('names any other place as the tab strip does', () => {
    expect(getPlaceLabelBlock('/reading', labels)).toBe('Reading')
  })
  it('names the full-screen sections of Home in the tab strip too, and drops the old word a saved tab has', () => {
    expect(getTabLabel('/ai-activity', labels)).toBe('AI activity')
    expect(resolvePreferredSameRouteTabLabel('Workspace', 'Reading')).toBe('Reading')
    expect(resolvePreferredSameRouteTabLabel('Thinking Space', 'Explorer')).toBe('Explorer')
    expect(resolvePreferredSameRouteTabLabel('My tab', 'Reading')).toBe('My tab')
  })
})
