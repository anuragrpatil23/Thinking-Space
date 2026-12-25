import { CapacitorHttp } from '@capacitor/core'
import { createGithubThreadsBlock } from '../../../../electron/src/lego_blocks/githubThreadsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { readPageGithubTokenBlock } from '@/services/lego_blocks/integrations/githubTokenStoreBlock'

// ⚠ SECURITY-CRITICAL: the person's threads repository on the iPhone and iPad.
//
// There is no other process there, so the page makes the requests, with the
// GitHub token the person typed in Settings on that device (the Keychain). What
// may be asked, and of which repository, is decided by the same code as on the
// Mac: electron/src/lego_blocks/githubThreadsBlock.ts. Only what is given here is
// offered: read, open a topic, post, take a label off. Moving and closing are not.
//
// The repository is always the one called `threads` of the token's own account:
// the choice of another is a file on the Mac, and a page must not take it from
// the vault. Nothing that was read is kept on the device. Rules: docs/contracts/SECURITY.md.

const API = 'https://api.github.com/'
const TIMEOUT_MS = 30_000

/** One request by the native layer. `fetch` there would follow a redirect, and take the token along. */
async function nativeFetch(url: string, init: RequestInit): Promise<Response> {
  // In a browser CapacitorHttp is `fetch` again, which follows a redirect.
  if (!isCapacitorNative()) throw new Error('Only the iPhone and iPad app asks GitHub here.')
  if (!url.startsWith(API)) throw new Error('Only GitHub is asked.')
  const answer = await CapacitorHttp.request({
    url,
    method: init.method,
    headers: init.headers as Record<string, string>,
    // The native layer makes the JSON itself, and refuses words that are JSON already.
    data: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    disableRedirects: true,
    connectTimeout: TIMEOUT_MS,
    readTimeout: TIMEOUT_MS,
  })
  const text = typeof answer.data === 'string' ? answer.data : JSON.stringify(answer.data ?? null)
  // An answer such as 204 may have no body at all, not even an empty one.
  return new Response(text === '' || answer.status === 204 ? null : text, { status: answer.status, headers: answer.headers })
}

const { known, look, comment, open, removeLabel } = createGithubThreadsBlock({ fetch: nativeFetch, token: readPageGithubTokenBlock })

export const githubThreadsPageBlock = { known, look, comment, open, removeLabel }
