// `thinkspc drawing build`: one page and everything it uses, as one HTML file
// that opens from disk with no network. Pure: files and packages come through
// the two readers it is given. It accepts any page and changes nothing it does
// not have to: what it cannot pack it leaves as it is and says so.
//
// Classic scripts are put where they stood. A module cannot be: modules name
// each other, and a file opened from disk may not load its neighbours. So each
// one travels as plain text, and a short script at the top gives it an address
// (a blob: URL) and tells the browser the names through one import map. No
// bundler, so every module runs exactly as it was published.

import { init as readLexer, parse as readImports } from 'es-module-lexer'

export interface DrawingPackageFile { name: string; version: string; path: string }
export interface DrawingPackSource {
  /** The page as written: a whole document, or a fragment with no <html>. */
  html: string
  /** A file beside the page, by its path from there; null when there is none. */
  readLocal: (path: string) => Promise<Uint8Array | null>
  /** A file of an npm package. With no path, the one the package names as its module. Throws in plain words. */
  readPackage: (file: { name: string; version: string; path?: string }) => Promise<{ path: string; bytes: Uint8Array }>
}
export interface DrawingPackResult {
  html: string
  /** What takes up the room: the page itself, its packages, its data, its other files. */
  parts: { name: string; bytes: number }[]
  /** Packages inside, as name@version. */
  packages: string[]
  /** What stayed outside or is worth knowing. */
  notes: string[]
  /** Every address the page loads that stayed outside, as the page wrote it. */
  outside: string[]
}

type Place = { kind: 'local'; path: string } | ({ kind: 'package' } & DrawingPackageFile)

const DATA_FILE = 'data.json'
const MARK = '<~kit~'
const text = (b: Uint8Array) => new TextDecoder().decode(b)
const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json', csv: 'text/csv', txt: 'text/plain', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', wasm: 'application/wasm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
}
const mimeOf = (path: string) => MIME[path.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'
const dataUrl = (path: string, bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${mimeOf(path)};base64,${btoa(s)}`
}

const join = (from: string, rel: string): string => {
  const out = from.split('/').slice(0, -1)
  for (const part of rel.split(/[?#]/)[0].split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part) }
  return out.join('/')
}
const isUrl = (s: string) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(s)

/** The npm file behind a CDN address, or null. Versions must be whole: "0.160" would be another file next month. */
export function drawingPackageOfUrlBlock(url: string): { name: string; version: string; path?: string } | null {
  const old = /^(?:https?:)?\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/(?:r(\d+)|(0\.\d+\.\d+))\/(three(?:\.module)?(?:\.min)?\.js)$/.exec(url)
  if (old) return { name: 'three', version: old[2] ?? `0.${old[1]}.0`, path: `build/${old[3]}` }
  const m = /^(?:https?:)?\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/((?:@[a-z0-9~._-]+\/)?[a-z0-9~._-]+)(?:@([^/?#]+))?(?:\/([^?#]*))?/i.exec(url)
  if (!m) return null
  if (!m[2] || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(m[2])) throw new Error(`${url} does not say which version of ${m[1]}. Write it whole, like ${m[1]}@1.2.3, so a rebuild next year makes the same page.`)
  return { name: m[1], version: m[2], path: m[3]?.replace(/\/\+esm$/, '') || undefined }
}

const idOf = (p: Place) => (p.kind === 'local' ? `page/${p.path}` : `${p.name}@${p.version}/${p.path}`)
/** Keep text from closing the <script> it is put in. Fine in JavaScript strings, which is where it happens. */
const safeScript = (s: string) => s.replace(/<\/script/gi, (m) => `<\\/${m.slice(2)}`)
/** The sha256 of a component's script, as hex: what `check` and `update --page` compare. */
export async function drawingComponentShaBlock(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const attr = (tag: string, name: string): string | null => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? (m[1] ?? m[2] ?? m[3]) : null }
const hasAttr = (tag: string, name: string) => new RegExp(`\\s${name}(?=[\\s=>]|$)`, 'i').test(tag)

async function replaceAsync(s: string, re: RegExp, f: (m: RegExpExecArray) => Promise<string>): Promise<string> {
  const out: string[] = []
  let last = 0
  for (const m of s.matchAll(re)) { out.push(s.slice(last, m.index), await f(m as RegExpExecArray)); last = m.index + m[0].length }
  return out.join('') + s.slice(last)
}

/** What `build.py` put round a page written as a fragment, kept letter for letter. */
const wrap = (s: string) => '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
  + '<style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n</head>\n<body>\n' + s + '\n</body>\n</html>\n'

const BOOT = `<script>(()=>{const imports={};for(const s of document.querySelectorAll('script[data-module]')){imports[s.dataset.module]=URL.createObjectURL(new Blob([s.textContent.replaceAll('${MARK}','<')],{type:'text/javascript'}));s.remove()}
const m=document.createElement('script');m.type='importmap';m.textContent=JSON.stringify({imports});document.currentScript.after(m)})()</script>`

export async function packDrawingBlock(o: DrawingPackSource): Promise<DrawingPackResult> {
  await readLexer
  const notes: string[] = [], packages = new Set<string>(), modules = new Map<string, string>(), outside = new Set<string>()
  const sizes = new Map<string, number>(), count = (name: string, n: number) => { sizes.set(name, (sizes.get(name) ?? 0) + n) }
  const note = (s: string) => { if (!notes.includes(s)) notes.push(s) }
  const usesData = o.html.includes('__DATA__') ? await o.readLocal(DATA_FILE) : null

  // ---- the page's own names for things
  let names: Record<string, string> = {}
  for (const m of o.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attr(m[0], 'type') !== 'importmap') continue
    try { names = { ...names, ...(JSON.parse(m[2]) as { imports?: Record<string, string> }).imports } } catch (e) { throw new Error(`The page's import map is not valid JSON: ${(e as Error).message}`) }
  }

  const readPlace = async (p: Place): Promise<{ place: Place; bytes: Uint8Array } | null> => {
    if (p.kind === 'local') { const bytes = await o.readLocal(p.path); return bytes && { place: p, bytes } }
    const got = await o.readPackage(p)
    packages.add(`${p.name}@${p.version}`)
    return { place: { ...p, path: got.path }, bytes: got.bytes }
  }
  const placeOfUrl = (url: string): Place | null => {
    const p = drawingPackageOfUrlBlock(url)
    return p && { kind: 'package', name: p.name, version: p.version, path: p.path ?? '' }
  }
  const placeOf = (spec: string, from: Place): Place | null => {
    if (isUrl(spec)) return placeOfUrl(spec)
    if (/^\.{0,2}\//.test(spec)) return { ...from, path: join(from.path, spec) }
    const whole = names[spec]
    const key = whole ? spec : Object.keys(names).filter((k) => k.endsWith('/') && spec.startsWith(k)).sort((a, b) => b.length - a.length)[0]
    if (key) { const to = names[key] + spec.slice(key.length); return isUrl(to) ? placeOfUrl(to) : { kind: 'local', path: join('', to) } }
    // a package that names itself (three's own examples import 'three')
    if (from.kind === 'package' && spec === from.name) return { ...from, path: '' }
    throw new Error(`${from.kind === 'local' ? 'The page' : from.name} imports "${spec}", and the page does not say where that is. Add it to the import map at the top of the page, for example "${spec}": "https://cdn.jsdelivr.net/npm/${spec.split('/').slice(0, spec[0] === '@' ? 2 : 1).join('/')}@<version>/<file>".`)
  }

  /** Files named in quotes, put in as data: URLs, so fetch, textures and workers find them. */
  const fillFiles = (code: string) => replaceAsync(code, /(["'`])((?:\.\/)?[\w][\w\-./ ]*\.[a-z0-9]{2,5})\1/gi, async (m) => {
    const path = join('', m[2])
    if (/\.html?$/i.test(path) || (usesData && path === DATA_FILE)) return m[0]
    const bytes = await o.readLocal(path)
    if (bytes) count(path, Math.ceil(bytes.length / 3) * 4)
    return bytes ? m[1] + dataUrl(path, bytes) + m[1] : m[0]
  })
  const fillCss = (css: string, from: Place) => replaceAsync(css, /url\(\s*(["']?)([^"')]+)\1\s*\)(\s*format\([^)]*\))?/gi, async (m) => {
    if (/^(data|blob):|^#/i.test(m[2])) return m[0]
    const p = isUrl(m[2]) ? placeOfUrl(m[2]) : ({ ...from, path: join(from.path, m[2]) } as Place)
    const got = p && (await readPlace(p).catch(() => null))
    if (!got) return m[0]
    // a font or picture a style names goes in as data: count that, under its package
    const packed = dataUrl(got.place.path, got.bytes)
    count(got.place.kind === 'package' ? `${got.place.name}@${got.place.version}` : got.place.path, packed.length)
    return `url(${packed})${m[3] ?? ''}`
  })

  const rewriteImports = async (code: string, from: Place): Promise<string> => {
    let out = '', last = 0
    for (const i of readImports(code)[0]) {
      if (i.n === undefined) { if (i.d >= 0) { outside.add('a module named while the page runs'); note('A module is imported by a name worked out while the page runs; that one is not inside the file.') } continue }
      const place = placeOf(i.n, from)
      if (!place) { if (isUrl(i.n) && !/^(data|blob):/.test(i.n)) { outside.add(i.n); note(`${i.n} is not an npm address, so it stays outside and needs the network. A jsDelivr npm link can be packed.`) } continue }
      const id = await addModule(place, i.n)
      // a dynamic import's span holds the quotes, a static one's does not
      out += code.slice(last, i.s) + (i.d >= 0 ? JSON.stringify(id) : id); last = i.e
    }
    return out + code.slice(last)
  }
  const addModule = async (place: Place, asked: string): Promise<string> => {
    if (modules.has(idOf(place))) return idOf(place)
    const got = await readPlace(place)
    if (!got) throw new Error(`The page imports "${asked}", and there is no file ${place.path} beside it.`)
    const id = idOf(got.place)
    if (modules.has(id)) return id
    modules.set(id, '') // its place in the list, so two modules may name each other
    let code = await rewriteImports(text(got.bytes), got.place)
    if (place.kind === 'local') code = await fillFiles(code)
    modules.set(id, code)
    count(got.place.kind === 'package' ? `${got.place.name}@${got.place.version}` : got.place.path, code.length)
    return id
  }

  // ---- walk the page's scripts in order, leaving comments alone
  const here: Place = { kind: 'local', path: '' }
  let late = '', hasModules = false
  const components: string[] = []
  let html = await replaceAsync(o.html, /<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, async (m) => {
    if (m[0].startsWith('<!--')) return m[0]
    const open = m[0].slice(0, m[0].indexOf('>')), type = (attr(open, 'type') ?? '').toLowerCase(), src = attr(open, 'src')
    if (type === 'importmap') return ''
    if (type === 'module') {
      hasModules = true
      if (!src) return `<script type="module">${safeScript(await fillFiles(await rewriteImports(m[2], here)))}</script>`
      const place = isUrl(src) ? placeOfUrl(src) : ({ kind: 'local', path: join('', src) } as Place)
      if (!place) { outside.add(src); note(`${src} stays outside and needs the network.`); return m[0] }
      return `<script type="module">import ${JSON.stringify(await addModule(place, src))}</script>`
    }
    if (type && !/javascript|ecmascript/.test(type)) return m[0]
    if (!src) {
      const code = /\bimport\s*\(/.test(m[2]) ? ((hasModules = true), await rewriteImports(m[2], here)) : m[2]
      return `${open}>${await fillFiles(code)}</script>`
    }
    const file = src.split(/[?#]/)[0].split('/').pop()!
    let body = isUrl(src) ? null : await o.readLocal(join('', src))
    // as build.py did: a CDN link or a neighbour, either way the copy kept in shared/ if there is one
    body ??= await o.readLocal(`../shared/${file}`)
    if (!body && isUrl(src)) { const place = placeOfUrl(src); if (place) body = (await readPlace(place))!.bytes }
    if (!body) { outside.add(src); note(`${src} is not beside the page and is not an npm link, so it stays outside.`); return m[0] }
    count(file, body.length)
    // a component of the drawing kit keeps its name, its users and its fingerprint, so it can be found and swapped in the finished page
    const component = attr(open, 'data-drawing-component')
    const label = component ? ` data-drawing-component="${component}" data-drawing-for="${attr(open, 'data-drawing-for') ?? 'page'}" data-sha256="${await drawingComponentShaBlock(body)}"` : ''
    if (component) components.push(component)
    const inline = `<script${label}>\n${safeScript(text(body))}\n</script>`
    if (hasAttr(open, 'defer')) { late += inline + '\n'; return '' }
    return inline
  })
  if (late) html = /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, () => `${late}</body>`) : html + late

  // ---- styles, fonts and pictures named by the page itself
  html = await replaceAsync(html, /<script\b[\s\S]*?<\/script\s*>|<style\b([^>]*)>([\s\S]*?)<\/style\s*>|<link\b[^>]*>|<(?:img|video|audio|source|image|track)\b[^>]*>/gi, async (m) => {
    const tag = m[0]
    if (/^<script/i.test(tag)) return tag
    if (/^<style/i.test(tag)) return `<style${m[1]}>${await fillCss(m[2], here)}</style>`
    const key = /^<(link|image)/i.test(tag) ? 'href' : 'src', url = attr(tag, key)
    if (!url || /^(data|blob):|^#/i.test(url)) return tag
    const rel = /^<link/i.test(tag) ? (attr(tag, 'rel') ?? '').toLowerCase() : ''
    if (rel && /preconnect|dns-prefetch|canonical|modulepreload/.test(rel)) return rel === 'canonical' ? tag : ''
    const place = isUrl(url) ? placeOfUrl(url) : ({ kind: 'local', path: join('', url) } as Place)
    const got = place && (await readPlace(place))
    if (!got) {
      outside.add(url)
      if (/fonts\.googleapis\.com/.test(url)) note('Google Fonts stay outside: offline the page uses the next font in its list. To carry a font inside, link its npm package, like https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5.2.8/latin-400.css')
      else note(`${url} ${isUrl(url) ? 'stays outside and needs the network' : 'is named by the page but is not beside it'}.`)
      return tag
    }
    count(got.place.kind === 'package' ? `${got.place.name}@${got.place.version}` : got.place.path, got.bytes.length)
    if (/stylesheet/.test(rel)) return `<style>${(await fillCss(text(got.bytes), got.place)).replace(/<\/style/gi, '<\\/style')}</style>`
    return tag.replace(url, () => dataUrl(got.place.path, got.bytes))
  })

  // ---- the modules and the data go in ahead of what uses them
  const dataTag = usesData ? `<script>window.__DATA__=${text(usesData).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\u0021--')};</script>\n` : ''
  if (hasModules) {
    const lib = [...modules].map(([id, code]) => `<script type="text/plain" data-module="${id}">${code.replace(/<(?=\/script|script|!--)/gi, MARK)}</script>\n`).join('')
    const first = html.search(/<script\b(?![^>]*text\/plain)/i)
    html = html.slice(0, first) + lib + (modules.size ? BOOT + '\n' : '') + dataTag + html.slice(first)
  } else if (dataTag) {
    const last = html.lastIndexOf('<script>')
    html = last < 0 ? dataTag + html : html.slice(0, last) + dataTag + html.slice(last)
  }
  if (!/<html[\s>]|<!doctype/i.test(o.html)) html = wrap(html)
  if (components.length) html = html.replace(/^(\s*<!doctype[^>]*>)?/i, (d) => `${d}\n<!-- drawing kit components: ${components.join(', ')} -->`)
  if (components.length) note(`Components inside: ${components.join(', ')}.`)
  if (usesData) count(DATA_FILE, usesData.length)
  const whole = new TextEncoder().encode(html).length, parts = [...sizes].map(([name, bytes]) => ({ name, bytes }))
  parts.push({ name: 'the page itself', bytes: Math.max(0, whole - parts.reduce((a, p) => a + p.bytes, 0)) })
  return { html, parts, packages: [...packages], notes, outside: [...outside] }
}

/**
 * The models a page asks for, and the inputs it names: `kit.model('gpt-2', { THREE, input: 'grass' })`
 * and `kit.modelNumbers('gpt-2', 'sea')`. A call that names no input gets the model's first.
 * Only names written out are seen; build says so when a page names none.
 */
export function drawingModelCallsBlock(html: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const want = (name: string, input: string | null) => {
    const list = out.get(name) ?? []
    if (!list.includes(input ?? '')) list.push(input ?? '')
    out.set(name, list)
  }
  for (const m of html.matchAll(/kit\.model\(\s*(['"`])([\w.-]+)\1\s*(?:,\s*\{([^}]*)\})?/g)) {
    const input = m[3] ? /\binput\s*:\s*(['"`])([^'"`]+)\1/.exec(m[3])?.[2] ?? null : null
    want(m[2], input)
  }
  for (const m of html.matchAll(/kit\.modelNumbers\(\s*(['"`])([\w.-]+)\1\s*(?:,\s*(['"`])([^'"`]+)\3)?/g)) want(m[2], m[4] ?? null)
  return out
}

/** A model's packed data and the kit's model part, put in before the page's first script, so they are there before any page script runs. */
export function withDrawingModelsBlock(html: string, models: { name: string; json: string }[], part: string): string {
  if (!models.length) return html
  const data = models.map((m) => `<script type="application/json" data-drawing-model="${m.name}">${m.json.replace(/</g, '\\u003c')}</script>`).join('\n')
  return beforeFirstScript(html, `${data}\n<script>${part.replace(/<\/script/gi, '<\\/script')}</script>\n`)
}

/** The recorded answers (the gzipped data file, as base64) put in the page for kit.answers. */
export function withDrawingAnswersBlock(html: string, base64: string): string {
  return beforeFirstScript(html, `<script type="application/octet-stream" data-drawing-answers>${base64}</script>\n`)
}

function beforeFirstScript(html: string, tags: string): string {
  const at = html.search(/<script\b/i)
  if (at >= 0) return html.slice(0, at) + tags + html.slice(at)
  const end = html.search(/<\/body>|<\/html>/i)
  return end >= 0 ? html.slice(0, end) + tags + html.slice(end) : html + tags
}
