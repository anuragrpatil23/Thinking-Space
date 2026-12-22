// A package file the page loaded from two addresses (`chunk-X.js?v=1` and `chunk-X.js`) runs as two
// copies, and CodeMirror and React both break on that, on some loads only. `npm run look` checks every
// page it opens for it. The usual cause: two dev servers writing to one cache (viteCacheDir.ts).

/** The prebuilt package files among `urls` that were loaded from more than one address. */
export function loadedTwice(urls) {
  const addresses = new Map()
  for (const url of urls) {
    const file = /\/deps\/([^?#]+\.js)/.exec(url)?.[1]
    if (file) addresses.set(file, (addresses.get(file) ?? new Set()).add(url))
  }
  return [...addresses].filter(([, found]) => found.size > 1).map(([file, found]) => `${file}: ${[...found].join(' and ')}`)
}
