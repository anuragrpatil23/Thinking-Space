// Sites whose pages turned out to be a "verify you are human" check that did not
// finish in the in-app browser. The next story from the site opens as text at once,
// after a restart too. A page that does load clears it, and after a few days the
// page is tried again, in case the site has stopped asking.
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

export const SITE_CHECK_KEPT_MS_BLOCK = 3 * 24 * 3600_000

/** Second-level names that belong to a country, not to a site (bbc.co.uk). */
const COUNTRY_SECOND_LEVEL = /^(co|com|org|net|gov|edu|ac)$/

/** The site an address belongs to: tech.slashdot.org and news.slashdot.org are one. */
export function siteOfUrlBlock(url: string): string | null {
  let host = ''
  try {
    const parsed = new URL(url)
    if (!/^https?:$/.test(parsed.protocol)) return null
    host = parsed.hostname.toLowerCase()
  } catch { return null }
  if (!host || host.includes(':') || /^[\d.]+$/.test(host)) return host || null
  const labels = host.split('.')
  const last = labels[labels.length - 1]
  const keep = labels.length > 2 && last.length === 2 && COUNTRY_SECOND_LEVEL.test(labels[labels.length - 2]) ? 3 : 2
  return labels.slice(-keep).join('.')
}

/** Each site and when its check was last seen (ms). */
function readSites(): Record<string, number> {
  const kept = getJsonStorageItem<unknown>(STORAGE_KEYS.siteChecks, {})
  return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept as Record<string, number> : {}
}

export function siteAsksForCheckBlock(url: string): boolean {
  const site = siteOfUrlBlock(url)
  if (site === null) return false
  const ago = Date.now() - Number(readSites()[site])
  return ago >= 0 && ago < SITE_CHECK_KEPT_MS_BLOCK
}

export function rememberSiteCheckBlock(url: string): void {
  const site = siteOfUrlBlock(url)
  if (site) setJsonStorageItem(STORAGE_KEYS.siteChecks, { ...readSites(), [site]: Date.now() })
}

export function forgetSiteCheckBlock(url: string): void {
  const site = siteOfUrlBlock(url)
  if (!site) return
  const { [site]: seen, ...others } = readSites()
  if (seen !== undefined) setJsonStorageItem(STORAGE_KEYS.siteChecks, others)
}
