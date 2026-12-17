// Sites whose pages turned out to be a "verify you are human" check that did not
// finish in the in-app browser. Kept for this session only: the next story from
// the site opens as text at once, and a page that does load clears it again.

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

const sites = new Set<string>()

export function siteAsksForCheckBlock(url: string): boolean {
  const site = siteOfUrlBlock(url)
  return site !== null && sites.has(site)
}

export function rememberSiteCheckBlock(url: string): void {
  const site = siteOfUrlBlock(url)
  if (site) sites.add(site)
}

export function forgetSiteCheckBlock(url: string): void {
  const site = siteOfUrlBlock(url)
  if (site) sites.delete(site)
}
