import { describe, expect, it } from 'vitest'
import { getTabLabel, resolvePreferredSameRouteTabLabel } from '@/services/lego_blocks/integrations/workspaceTabsBlock'

describe('getTabLabel for files', () => {
  it('names a note by its own name, and says when a file is from outside the folder', () => {
    expect(getTabLabel(`/thinking-space?file=${encodeURIComponent('notes/plan.md')}`, new Map())).toBe('plan.md')
    expect(getTabLabel(`/thinking-space?file=${encodeURIComponent('/Volumes/repo/docs/PLAN.md')}`, new Map())).toBe('External · PLAN.md')
  })

  it('a tab saved with the old name of its place loses it', () => {
    expect(resolvePreferredSameRouteTabLabel('Space · plan.md', 'plan.md')).toBe('plan.md')
  })
})
