import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { fetchRssFeedTextBlock } from '@/services/lego_blocks/integrations/rssFeedFetchBlock'
import type { RssFeedConfigBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { feedAddressFromTypedBlock, feedLinkInPageBlock } from '@/services/lego_blocks/units/rssFeedLinkBlock'
import { parseRssFeedBlock } from '@/services/lego_blocks/units/rssFeedParseBlock'
import { addRssFeedOrch, prefsToChangeOrch } from '@/services/orchestrators/rssFeedOrch'

export interface RssFollowedBlock {
  feed: RssFeedConfigBlock
  /** `unchecked`: kept, and nobody could ask the site yet (offline, or a browser that may not). */
  outcome: 'followed' | 'already' | 'unchecked'
}

/** The feed's own title when the text is a feed, null when it is something else. */
function feedTitleIn(body: string): string | null {
  try {
    return parseRssFeedBlock(body, 'asked').title
  } catch {
    return null
  }
}

/** A failure here says something about the address only where the app may ask any site, and is online. */
const canTell = () => isElectron() && navigator.onLine

async function textAt(url: string): Promise<string | null> {
  const { host } = new URL(url)
  let answer: Awaited<ReturnType<typeof fetchRssFeedTextBlock>>
  try {
    answer = await fetchRssFeedTextBlock(url)
  } catch {
    if (!canTell()) return null
    throw new Error(`Nothing could be fetched from ${host}. Look at the address, or try again later.`)
  }
  if (answer.status < 200 || answer.status >= 300) throw new Error(`${host} has nothing at this address (it answered ${answer.status}).`)
  return answer.body
}

/**
 * Follow what was typed: the address of a feed, or of a site whose page names
 * its feed. It is asked once, the way every feed is fetched, before it joins.
 * Throws a sentence for the person when there is no feed there; then nothing
 * was added. Where nobody can tell, the address is kept as it is.
 */
export async function followRssFeedOrch(typed: string): Promise<RssFollowedBlock> {
  const address = feedAddressFromTypedBlock(typed)
  if (!address) throw new Error(`“${typed.trim()}” is not a web address.`)
  const { feeds } = await prefsToChangeOrch()
  const followed = (url: string) => feeds.find(feed => feedAddressFromTypedBlock(feed.url) === url)
  const add = async (url: string, title?: string, outcome: RssFollowedBlock['outcome'] = 'followed'): Promise<RssFollowedBlock> => {
    const there = followed(url)
    return there ? { feed: there, outcome: 'already' } : { feed: await addRssFeedOrch(url, title), outcome }
  }
  if (followed(address)) return add(address)

  const body = await textAt(address)
  if (body === null) return add(address, undefined, 'unchecked')
  const title = feedTitleIn(body)
  if (title !== null) return add(address, title)

  const link = feedLinkInPageBlock(body, address)
  if (link) {
    if (followed(link)) return add(link)
    const found = await textAt(link)
    const foundTitle = found === null ? null : feedTitleIn(found)
    if (foundTitle !== null) return add(link, foundTitle)
  }
  throw new Error(`There is no feed at ${new URL(address).host}. Many sites have a link called RSS or Feed: paste that one.`)
}
