// `thinkspc drawing adopt`, the half with no disk in it: what a finished page
// asks the network for while it runs, and the files a source folder names but
// lost, read back out of the page that was built from it. The disk half is in
// orchestrators/drawingToolsBlock.ts; packing itself is drawingPackBlock.

type Tag = { open: string; body: string }

const scriptsOf = (html: string): Tag[] => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map((m) => ({ open: `<script${m[1]}>`, body: m[2] }))
const typeOf = (open: string) => (/\stype\s*=\s*["']?([^"'\s>]+)/i.exec(open)?.[1] ?? '').toLowerCase()
const srcOf = (open: string) => /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(open)?.slice(1).find((v) => v !== undefined) ?? null
const isJs = (open: string) => { const t = typeOf(open); return !t || /javascript|ecmascript/.test(t) }

/**
 * Addresses written out in a page's scripts that it may load while it runs
 * (a fetch, a texture, a model file). Imports are not here: build packs those
 * or says it cannot. Namespace names like http://www.w3.org/2000/svg are not loads.
 */
export function drawingRuntimeAddressesBlock(html: string): string[] {
  const out = new Set<string>()
  for (const s of scriptsOf(html)) {
    const type = typeOf(s.open)
    if (type && type !== 'module' && !isJs(s.open)) continue
    for (const m of s.body.matchAll(/(\bfrom\s*|\bimport\s*\(\s*)?(["'`])(https?:\/\/[^"'`\s]+)\2/g)) {
      if (m[1] || /^https?:\/\/www\.w3\.org\//.test(m[3])) continue
      out.add(m[3])
    }
  }
  return [...out]
}

/** Scripts build puts in a page that its source does not have. */
const inserted = (t: Tag) => /data-module|data-drawing-/.test(t.open) || /^\(\(\)=>\{const imports=\{\}/.test(t.body) || /^window\.__DATA__=/.test(t.body)

/**
 * The classic scripts a source names by file (`<script src="three.min.js">`),
 * read back from the page built from it, where build put each one in its place.
 * Throws, in plain words, when the two pages do not line up script for script.
 */
export function drawingRecoverScriptsBlock(source: string, finished: string): Map<string, string> {
  const src = scriptsOf(source).filter((t) => typeOf(t.open) !== 'importmap')
  // build moves deferred scripts to the end of the page
  const ordered = [...src.filter((t) => !/\sdefer\b/i.test(t.open)), ...src.filter((t) => /\sdefer\b/i.test(t.open))]
  const built = scriptsOf(finished).filter((t) => !inserted(t))
  if (ordered.length !== built.length) throw new Error(`The source has ${ordered.length} scripts and the finished page ${built.length}, so which is which cannot be told.`)
  const out = new Map<string, string>()
  ordered.forEach((t, i) => {
    const b = built[i], file = srcOf(t.open)
    if (file && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(file) && typeOf(t.open) !== 'module' && isJs(t.open)) {
      if (srcOf(b.open)) throw new Error(`The finished page still loads ${srcOf(b.open)} where the source names ${file}, so it does not hold a copy.`)
      out.set(file, b.body.replace(/^\n/, '').replace(/\n$/, ''))
    } else if (!file && isJs(t.open) && typeOf(t.open) !== 'module') {
      const head = t.body.trim().slice(0, 80)
      if (head && !b.body.includes(head)) throw new Error(`Script ${i + 1} of the source is not the one in the same place in the finished page, so which is which cannot be told.`)
    }
  })
  return out
}
