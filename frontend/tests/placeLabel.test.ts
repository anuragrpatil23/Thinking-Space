import { describe, expect, it } from 'vitest'
import { getPlaceLabelBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'

const labels = new Map([['/feed', 'Feed'], ['/reading', 'Reading']])

describe('getPlaceLabelBlock names what is on screen', () => {
  it('names the Feed, not F9, when the Feed is shown inside F9', () => {
    expect(getPlaceLabelBlock('/webull?subtab=feed&rss=abc', labels, '/webull?subtab=feed')).toBe('Feed')
    expect(getPlaceLabelBlock('/tab/f9?subtab=feed', labels, '/tab/f9?subtab=feed&show=page')).toBe('Feed')
    expect(getPlaceLabelBlock('/webull?subtab=study', new Map([['/webull', 'Acme']]), '/webull?subtab=feed')).toBe('Acme')
  })
  it('names a note by its own name', () => {
    expect(getPlaceLabelBlock(`/thinking-space?file=${encodeURIComponent('notes/My plan.md')}`, labels)).toBe('My plan')
    expect(getPlaceLabelBlock(`/thinking-space?file=${encodeURIComponent('d/Sketch.excalidraw.md')}`, labels)).toBe('Sketch')
  })
  it('names any other place as the tab strip does', () => {
    expect(getPlaceLabelBlock('/reading', labels)).toBe('Reading')
  })
})
