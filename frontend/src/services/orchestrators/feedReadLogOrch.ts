// Write the feed's daily record (feedReadLogBlock) into the Feed's folder.
//
// Desktop only, so one device writes. Only the last week is rewritten: older
// days are settled, and the article cache that rebuilds them expires. A day's
// file is never replaced by one with fewer stories — the cache may already
// have lost some of that day's articles, and the file is the record.

import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { rssReaderFeedsBlock, type RssFeedPreferencesBlock, type RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { buildRssDayInboxBlock, recentRssFeedsBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { buildFeedReadLogBlock, feedReadLogPathBlock, feedReadLogStoryCountBlock } from '@/services/lego_blocks/units/feedReadLogBlock'
import { feedFolderOrch } from './feedFolderOrch'

const REWRITE_DAYS = 7

let writing: Promise<number> | null = null

/** Bring the last week's day files up to date; returns how many were written. */
export function writeFeedReadLogsOrch(feeds: RssFeedResultBlock[], preferences: RssFeedPreferencesBlock | null): Promise<number> {
  if (writing) return writing
  writing = (async () => {
    if (!isElectron() || !preferences || feeds.length === 0) return 0
    const folder = await feedFolderOrch()
    if (!folder) return 0
    const days = buildRssDayInboxBlock({ feeds: recentRssFeedsBlock(rssReaderFeedsBlock(feeds, preferences), REWRITE_DAYS + 1), configs: preferences.feeds })
      .filter(day => day.day !== 'undated')
      .slice(0, REWRITE_DAYS)
    let written = 0
    for (const day of days) {
      const path = feedReadLogPathBlock(folder, day.day)
      const next = buildFeedReadLogBlock(day)
      // One that cannot be read now may hold more stories than the cache still has: it is left for the next time
      let isNews = false
      await changeFileBlock(path, (current) => {
        isNews = current !== next && !(current && feedReadLogStoryCountBlock(current) > day.storyCount)
        return isNews ? next : null
      }).then(() => { if (isNews) written += 1 }, (error: unknown) => console.warn(`[feed] ${path} was not brought up to date`, error))
    }
    return written
  })().finally(() => { writing = null })
  return writing
}
