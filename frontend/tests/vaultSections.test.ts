import { describe, expect, it } from 'vitest'
import { dailyInsightsPathBlock } from '@/services/lego_blocks/integrations/dailyInsightsBlock'
import { extractSection, projectContainerFoldersBlock } from '@/services/lego_blocks/units/vaultConstantsBlock'

describe('sections of a vault', () => {
  it('come from the projects a person set up', () => {
    const containers = projectContainerFoldersBlock(['work/garden', 'work/house/roof', 'home/a/b', 'notes', 'notes/trips', '/Users/me/code/app', ''])
    expect([...containers]).toEqual(['work'])
    expect(extractSection('work/garden/plan.md', containers)).toBe('garden')
    expect(extractSection('work/other/plan.md', containers)).toBe('other')
    expect(extractSection('home/a/b/c.md', containers)).toBe('home')
    expect(extractSection('notes/trips/rome.md', containers)).toBe('notes')
  })

  it('files a loose note under its folder, never under its own name', () => {
    expect(extractSection('work/loose.md', new Set(['work']))).toBe('work')
    expect(extractSection('loose.md', new Set(['work']))).toBe('Other')
  })

  it('are the top folders when there are no projects', () => {
    expect(extractSection('work/garden/plan.md', projectContainerFoldersBlock([]))).toBe('work')
  })
})

describe('where an insights note goes', () => {
  const file = '2026-12-22-insights.md'
  it('starts in insights/', () => {
    expect(dailyInsightsPathBlock([], file)).toBe('insights/2026-12-22-insights.md')
    expect(dailyInsightsPathBlock(['ideas/not-one.md'], file)).toBe('insights/2026-12-22-insights.md')
  })
  it('stays where the person keeps them', () => {
    expect(dailyInsightsPathBlock(['old/2026-01-01-insights.md', 'me/log/2026-05-29-insights.md'], file)).toBe('me/log/2026-12-22-insights.md')
    expect(dailyInsightsPathBlock(['2026-05-29-insights.md'], file)).toBe(file)
  })
  it('adds to that day’s own note wherever it is', () => {
    expect(dailyInsightsPathBlock(['a/2026-12-22-insights.md', 'b/2026-12-23-insights.md'], file)).toBe('a/2026-12-22-insights.md')
  })
})
