import { expect, it } from 'vitest'
import type { RssDayInboxBlock } from '../src/services/lego_blocks/units/rssStoryBlock'
import { flattenRssDayRowsBlock } from '../src/services/lego_blocks/units/rssRowsBlock'

const source = (feedId: string, ...ids: string[]) => ({ feedId, stories: ids.map(id => ({ lead: { item: { id } }, others: [] })) })
const days = [
  { day: '2026-12-21', sources: [source('a', 'a1', 'a2'), source('b', 'b1')] },
  { day: '2026-12-20', sources: [source('a', 'a3')] },
] as unknown as RssDayInboxBlock[]
const ids = (foldedDays: string[], foldedSources: string[]) => flattenRssDayRowsBlock(days, new Set(foldedDays), new Set(foldedSources)).map(row => row.itemId)

it('walks the stories by day and group, and leaves out what is folded', () => {
  expect(ids([], [])).toEqual(['a1', 'a2', 'b1', 'a3'])
  expect(ids(['2026-12-20'], ['2026-12-21|a'])).toEqual(['b1'])
  expect(flattenRssDayRowsBlock(days, new Set(), new Set())[2]).toEqual({ rowId: 'day:2026-12-21::b1', itemId: 'b1', group: '2026-12-21|b' })
})
