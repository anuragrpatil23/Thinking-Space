import { describe, expect, it } from 'vitest'
import { collectPersonalTabsBlock, definePersonalTabBlock, personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'

const Icon = () => null
const tab = (id: string, extra: Record<string, unknown> = {}) => ({ default: definePersonalTabBlock({ id, label: id, icon: Icon, load: async () => ({ default: Icon }), ...extra }) })

describe('personal tab discovery', () => {
  it('lists tabs by order, then label', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/zebra/tab.tsx': tab('zebra'),
      '../my-tabs/apple/tab.tsx': tab('apple'),
      '../my-tabs/first/tab.tsx': tab('first', { order: 1 }),
    })
    expect(problems).toEqual([])
    expect(tabs.map(entry => entry.id)).toEqual(['first', 'apple', 'zebra'])
    expect(personalTabRouteBlock('apple')).toBe('/tab/apple')
  })

  it('reports a file that is not a usable tab and still lists the others', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/good/tab.tsx': tab('good'),
      '../my-tabs/empty/tab.tsx': {},
      '../my-tabs/renamed/tab.tsx': tab('other-name'),
      '../my-tabs/Bad Id/tab.tsx': tab('Bad Id'),
      '../my-tabs/no-load/tab.tsx': { default: { id: 'no-load', label: 'x', icon: Icon } },
    })
    expect(tabs.map(entry => entry.id)).toEqual(['good'])
    expect(problems.map(problem => problem.path.split('/')[2])).toEqual(['Bad Id', 'empty', 'no-load', 'renamed'])
    expect(problems.find(problem => problem.path.includes('renamed'))?.reason).toContain('same as its folder')
  })

  it('takes a settings page when it is a loader, and says so when it is not', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/with-settings/tab.tsx': tab('with-settings', { settings: async () => ({ default: Icon }) }),
      '../my-tabs/bad-settings/tab.tsx': tab('bad-settings', { settings: 'SettingsOrch' }),
    })
    expect(tabs.map(entry => entry.id)).toEqual(['with-settings'])
    expect(problems[0].reason).toContain('settings')
  })

  it('keeps the first of two tabs with one id', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../starter-tabs/same/tab.tsx': tab('same'),
      '../my-tabs/same/tab.tsx': tab('same'),
    })
    expect(tabs).toHaveLength(1)
    expect(problems[0].reason).toContain('already uses the id')
  })
})
