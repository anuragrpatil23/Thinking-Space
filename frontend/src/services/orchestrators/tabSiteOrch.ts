import { SyncAwayError, SyncNeedsYouError, SyncNotCoveredError } from '@/services/orchestrators/syncEngineOrch'
import { fetchTabWebTextOrch, readTabSecretStatusOrch, requestWithTabSecretOrch, type TabWebAnswerBlock } from '@/services/orchestrators/tabServicesOrch'

export interface TabSiteRequestBlock {
  tab: string
  /** What the person calls the site: it stands in every sentence they may read. */
  site: string
  url: string
  /** The name of the tab's key for it (useTabSecretBlock). Used when it is saved; without one the site is asked as anybody. */
  key?: string
  /** The site answers nobody without the key: until one is saved it is not asked, and the person is. */
  needsKey?: boolean
  /** Sent with the key. Say where the key goes with `{{secret}}`; when no header does, it is `Authorization: Bearer {{secret}}`. */
  headers?: Record<string, string>
  /** 'text' for the answer as it came (a CSV, a page); else it is read as JSON. */
  as?: 'json' | 'text'
}

/** Some sites say "too many requests" as a 403, in words only. */
const LIMIT_WORDS = /rate.?limit|too many requests|quota|slow down|abuse|try again later/i

/** No answer at all, in the words of the desktop app, Node or a browser. What is wrong with the request itself says something else. */
const NO_ANSWER = /took too long|timed? ?out|socket hang up|connection (?:was )?(?:reset|closed)|\b(?:ETIMEDOUT|ECONN[A-Z]+|EPIPE|ENOTFOUND|EAI_AGAIN|EHOST[A-Z]+|ENET[A-Z]+)\b|failed to fetch|fetch failed|load failed|networkerror/i

/** Down or busy for now, whoever asks and whatever for: a gateway with nothing behind it, "service unavailable", too slow. */
const NOT_NOW = new Set([408, 502, 503, 504])

/** Why the site did not answer, as the sync understands it: ask the person, wait, nothing there, or a failure. */
function refusal({ status, body }: TabWebAnswerBlock, site: string, hasKey: boolean, takesKey: boolean): Error {
  if (status === 429 || (status === 403 && LIMIT_WORDS.test(body.slice(0, 4000)))) return new SyncAwayError(`${site} asked to be left alone for a while.`)
  if (NOT_NOW.has(status)) return new SyncAwayError(`${site} is not working just now (${status}).`)
  if (status === 401 && hasKey) return new SyncNeedsYouError(`${site} refused the key. Put in a new one in Settings, Accounts.`)
  if (status === 401 && takesKey) return new SyncNeedsYouError(`${site} wants a key. Add it in Settings, Accounts.`)
  if (status === 403 && takesKey) return new SyncNeedsYouError(hasKey ? `${site} does not let your key see this.` : `${site} did not allow this. It may want a key: add one in Settings, Accounts.`)
  if (status === 404 && takesKey) return new SyncNeedsYouError(hasKey ? `${site} does not show this with your key.` : `${site} does not show this. If it is private, add a key in Settings, Accounts.`)
  if (status === 404) return new SyncNotCoveredError(`${site} has nothing at this address.`)
  if (status === 401 || status === 403) return new Error(`${site} did not allow this (${status}).`)
  // Redirects are followed for nobody's key: the desktop app hands them back as they came.
  if (status >= 300 && status < 400) return new Error(`${site} has moved this to another address (${status}).`)
  if (status >= 500) return new Error(`${site} could not answer this (${status}).`)
  return new Error(`${site} answered ${status}.`)
}

/**
 * Read a site's answer, with the tab's key when one is saved:
 *
 *   const issues = await readTabSiteOrch<Issue[]>({ tab: TAB, site: 'GitHub', key: GITHUB_KEY, url })
 *
 * A refusal is thrown in words the person can read, and as what a sync's `update` should throw: it
 * needs the person, wait for the next check, or nothing there. Outside a sync, show its `message`.
 *
 * The desktop app puts the key in, and only for the host the key was saved for: another host is
 * refused, a redirect is handed back and not followed, and the key is taken out of an error's text.
 */
export async function readTabSiteOrch<T = unknown>(request: TabSiteRequestBlock & { as?: 'json' }): Promise<T>
export async function readTabSiteOrch(request: TabSiteRequestBlock & { as: 'text' }): Promise<string>
export async function readTabSiteOrch({ tab, site, url, key, needsKey = false, headers = {}, as = 'json' }: TabSiteRequestBlock): Promise<unknown> {
  const hasKey = key !== undefined && (await readTabSecretStatusOrch(tab, key)).saved
  // Without a key there is nothing to put in its place: the site is not sent the bare words.
  if ((needsKey || url.includes('{{secret}}')) && !hasKey) throw new SyncNeedsYouError(`${site} wants a key. Add it in Settings, Accounts.`)
  const placesKey = url.includes('{{secret}}') || Object.values(headers).some(value => value.includes('{{secret}}'))
  const asked = key !== undefined && hasKey
    ? requestWithTabSecretOrch(tab, key, { url, headers: placesKey ? headers : { Authorization: 'Bearer {{secret}}', ...headers } })
    : fetchTabWebTextOrch(url)
  const answer = await asked.catch((error: unknown) => {
    if (NO_ANSWER.test(error instanceof Error ? error.message : String(error))) throw new SyncAwayError(`${site} did not answer just now.`)
    throw error
  })
  if (!answer.ok) throw refusal(answer, site, hasKey, key !== undefined)
  if (as === 'text') return answer.body
  try {
    return JSON.parse(answer.body)
  } catch {
    throw new Error(`${site} did not answer with data.`)
  }
}
