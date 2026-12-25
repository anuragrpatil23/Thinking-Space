/**
 * What somebody typed as a feed's address, as an address: `https://` where it
 * was left out, `feed:` as browsers once wrote it. Null when it is not one.
 */
export function feedAddressFromTypedBlock(typed: string): string | null {
  const said = typed.trim().replace(/^feed:(\/\/)?(?=https?:)/i, '').replace(/^feed:(\/\/)?/i, 'https://')
  if (!said || /\s/.test(said)) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(said) ? said : `https://${said}`)
    // `mailto:me@…` would else be a site with a name in front.
    if (!/^https?:$/.test(url.protocol) || url.username || !/^([^.]+\.)+[^.]{2,}\.?$/.test(url.hostname)) return null
    return url.href
  } catch {
    return null
  }
}

/** The feed a site's page names in its head, as an address; its comments' feed only when there is no other. Null when it names none. */
export function feedLinkInPageBlock(html: string, pageUrl: string): string | null {
  const page = new DOMParser().parseFromString(html, 'text/html')
  const links = [...page.querySelectorAll('link[rel~="alternate" i][href]')]
    .filter(link => /^application\/(rss\+xml|atom\+xml|feed\+json)\b/i.test(link.getAttribute('type')?.trim() ?? ''))
    .flatMap((link) => {
      try {
        const url = new URL(link.getAttribute('href')!, pageUrl)
        return /^https?:$/.test(url.protocol) ? [{ href: url.href, isComments: /comments/i.test(`${link.getAttribute('title') ?? ''} ${url.pathname}`) }] : []
      } catch {
        return []
      }
    })
  return (links.find(link => !link.isComments) ?? links[0])?.href ?? null
}
