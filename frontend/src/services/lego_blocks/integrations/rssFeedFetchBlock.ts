// A feed's text from its address: through the main process on the desktop, which no site's CORS rules stop, and
// by the browser elsewhere. Gives up after twelve seconds.
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'

const RSS_FETCH_TIMEOUT_MS = 12_000

export async function fetchRssFeedTextBlock(url: string): Promise<{ status: number; body: string }> {
  if (isElectron() && window.electronAPI?.fetchText) {
    return await raceTimeoutBlock(
      window.electronAPI.fetchText(url),
      RSS_FETCH_TIMEOUT_MS,
      `RSS fetch timed out after ${Math.round(RSS_FETCH_TIMEOUT_MS / 1000)}s`,
    )
  }

  const controller = new AbortController()
  const timeoutHandle = window.setTimeout(() => controller.abort(), RSS_FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal })
    return { status: response.status, body: await response.text() }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`RSS fetch timed out after ${Math.round(RSS_FETCH_TIMEOUT_MS / 1000)}s`)
    }
    throw error
  } finally {
    window.clearTimeout(timeoutHandle)
  }
}

async function raceTimeoutBlock<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  let timeoutHandle: number | null = null
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutHandle = window.setTimeout(() => reject(new Error(message)), timeoutMs)
      }),
    ])
  } finally {
    if (timeoutHandle !== null) {
      window.clearTimeout(timeoutHandle)
    }
  }
}
