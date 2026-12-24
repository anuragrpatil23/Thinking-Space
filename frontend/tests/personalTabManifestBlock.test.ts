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

  it('takes widgets that are whole, each with an id of its own', () => {
    const widget = { id: 'today', name: 'Today', says: 'what is due', size: { w: 200, h: 150 }, load: async () => ({ default: Icon }) }
    const problemsOf = (widgets: unknown) => collectPersonalTabsBlock({ '../my-tabs/plants/tab.tsx': tab('plants', { widgets }) }).problems.length
    expect(problemsOf([widget, { ...widget, id: 'later', minSize: { w: 160, h: 120 } }])).toBe(0)
    for (const wrong of [widget, [null], [widget, widget], [{ ...widget, id: 'To Day' }], [{ ...widget, size: { w: 200 } }], [{ ...widget, load: undefined }]]) expect(problemsOf(wrong)).toBe(1)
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

  it('takes the rows of a settings page for the search, and none without the page', () => {
    const settingsRows = [{ label: 'Beds', words: 'garden' }]
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/rows/tab.tsx': tab('rows', { settings: async () => ({ default: Icon }), settingsRows }),
      '../my-tabs/no-page/tab.tsx': tab('no-page', { settingsRows }),
    })
    expect(tabs.map(entry => entry.settingsRows)).toEqual([settingsRows])
    expect(problems.map(problem => problem.reason)).toEqual([expect.stringContaining('settingsRows')])
  })

  it('takes a settings page when it is a loader, and says so when it is not', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/with-settings/tab.tsx': tab('with-settings', { settings: async () => ({ default: Icon }) }),
      '../my-tabs/with-accounts/tab.tsx': tab('with-accounts', { accounts: async () => ({ default: Icon }) }),
      '../my-tabs/bad-accounts/tab.tsx': tab('bad-accounts', { accounts: 'AccountsOrch' }),
      '../my-tabs/bad-settings/tab.tsx': tab('bad-settings', { settings: 'SettingsOrch' }),
    })
    expect(tabs.map(entry => entry.id)).toEqual(['with-accounts', 'with-settings'])
    expect(problems.map(problem => problem.reason)).toEqual([expect.stringContaining('accounts'), expect.stringContaining('settings')])
  })

  it('keeps the first of two tabs with one id', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../example-tabs/same/tab.tsx': tab('same'),
      '../my-tabs/same/tab.tsx': tab('same'),
    })
    expect(tabs).toHaveLength(1)
    expect(problems[0].reason).toContain('already uses the id')
  })

  it('takes the id from the file name when several tabs share one folder', () => {
    const { tabs, problems } = collectPersonalTabsBlock({ '../own-folder/older.tab.tsx': tab('older') })
    expect(problems).toEqual([])
    expect(tabs.map(entry => entry.id)).toEqual(['older'])
  })

  it('takes iconText in place of an icon, and needs one of the two', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/text/tab.tsx': tab('text', { icon: undefined, iconText: 'f9' }),
      '../my-tabs/long/tab.tsx': tab('long', { iconText: 'toolong' }),
      '../my-tabs/none/tab.tsx': tab('none', { icon: undefined }),
    })
    expect(tabs.map(entry => entry.id)).toEqual(['text'])
    expect(problems.map(problem => problem.reason)).toEqual([expect.stringContaining('iconText'), expect.stringContaining('icon from lucide-react')])
  })

  it('refuses a former address or a Feed address that is not one', () => {
    const { tabs, problems } = collectPersonalTabsBlock({
      '../my-tabs/moved/tab.tsx': tab('moved', { formerAddresses: ['/old'], feedAddress: '/tab/moved?view=feed' }),
      '../my-tabs/bad-old/tab.tsx': tab('bad-old', { formerAddresses: ['old name'] }),
      '../my-tabs/bad-feed/tab.tsx': tab('bad-feed', { feedAddress: '/tab/moved' }),
    })
    expect(tabs.map(entry => entry.id)).toEqual(['moved'])
    expect(problems).toHaveLength(2)
  })
})
