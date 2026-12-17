// Files out of npm packages, for `thinkspc drawing build`: node only, used by
// the CLI. A package is fetched once as npm publishes it, its sha512 is checked
// against the registry's, and it stays in ~/.thinking-space/cache/npm. Nothing
// is installed, unpacked to disk or run. The request carries a package name and
// a version and nothing else.

import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { gunzipSync } from 'node:zlib'

const REGISTRY = 'https://registry.npmjs.org'
const NAME = /^(@[a-z0-9~][a-z0-9~._-]*\/)?[a-z0-9~][a-z0-9~._-]*$/
const VERSION = /^\d+\.\d+\.\d+(-[\w.]+)?$/
const cacheRoot = () => process.env.THINKSPC_PACKAGE_CACHE || path.join(os.homedir(), '.thinking-space', 'cache', 'npm')
const open = new Map<string, Map<string, Uint8Array>>()

interface Listing { version: string; dist: { tarball: string; integrity: string } }

async function ask(name: string, version: string): Promise<Listing> {
  const res = await fetch(`${REGISTRY}/${name.replace('/', '%2f')}/${version}`, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (res.status === 404) throw new Error(`npm has no ${name}@${version}.`)
  if (!res.ok) throw new Error(`npm answered ${res.status} for ${name}@${version}.`)
  const got = (await res.json()) as Listing
  if (!VERSION.test(got?.version ?? '') || !/^sha512-/.test(got?.dist?.integrity ?? '') || !got.dist.tarball?.startsWith(`${REGISTRY}/`)) throw new Error(`npm's answer for ${name}@${version} is not one this can check, so it is not used.`)
  return got
}

const kept = (name: string) => path.join(cacheRoot(), name.replace('/', '+'))
const matches = (bytes: Uint8Array, integrity: string) => integrity.split(' ').includes(`sha512-${createHash('sha512').update(bytes).digest('base64')}`)

/** The files of a .tgz by path, without the leading `package/`. Pure. */
export function readTgzBlock(tgz: Uint8Array): Map<string, Uint8Array> {
  const b = gunzipSync(tgz), out = new Map<string, Uint8Array>()
  const str = (from: number, n: number) => { const s = b.subarray(from, from + n); const end = s.indexOf(0); return s.subarray(0, end < 0 ? n : end).toString('utf8') }
  let at = 0, long = ''
  while (at + 512 <= b.length && b[at]) {
    const size = parseInt(str(at + 124, 12).trim() || '0', 8), kind = String.fromCharCode(b[at + 156] || 48), prefix = str(at + 345, 155)
    const name = long || (prefix ? `${prefix}/` : '') + str(at, 100), body = b.subarray(at + 512, at + 512 + size)
    long = ''
    if (kind === 'L') long = body.toString('utf8').replace(/\0.*$/s, '')
    else if (kind === 'x') long = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))?.[1] ?? ''
    else if (kind === '0') out.set(name.replace(/^[^/]+\//, ''), body)
    at += 512 + Math.ceil(size / 512) * 512
  }
  return out
}

async function openPackage(name: string, version: string): Promise<Map<string, Uint8Array>> {
  if (!NAME.test(name) || !VERSION.test(version)) throw new Error(`"${name}@${version}" is not a package name and a whole version.`)
  const key = `${name}@${version}`, ready = open.get(key)
  if (ready) return ready
  const file = path.join(kept(name), `${version}.tgz`), sum = `${file}.sha512`
  let bytes: Uint8Array | null = null
  try { const b = fs.readFileSync(file); if (matches(b, fs.readFileSync(sum, 'utf8').trim())) bytes = b } catch { /* not here yet */ }
  if (!bytes) {
    let listing: Listing
    try { listing = await ask(name, version) } catch (e) {
      throw (e as Error).message.startsWith('npm') ? e : new Error(`${key} is not on this computer yet and npm cannot be reached. Build once with the network on; after that it works offline.`)
    }
    const res = await fetch(listing.dist.tarball, { redirect: 'error', signal: AbortSignal.timeout(120_000) })
    if (!res.ok) throw new Error(`npm answered ${res.status} for the files of ${key}.`)
    const got = new Uint8Array(await res.arrayBuffer())
    if (!matches(got, listing.dist.integrity)) throw new Error(`The files npm sent for ${key} do not match their own checksum, so they are not used.`)
    fs.mkdirSync(kept(name), { recursive: true })
    // whole or not at all: another build may be reading
    for (const [to, body] of [[sum, listing.dist.integrity], [file, got]] as const) { const part = `${to}.${process.pid}.part`; fs.writeFileSync(part, body); fs.renameSync(part, to) }
    bytes = got
  }
  const files = readTgzBlock(bytes)
  open.set(key, files)
  return files
}

type Exports = string | { [key: string]: Exports } | undefined
const pick = (e: Exports): string | undefined => (typeof e === 'string' ? e : e && (pick(e.browser) ?? pick(e.import) ?? pick(e.module) ?? pick(e.default)))

export async function readPackageFileBlock(file: { name: string; version: string; path?: string }): Promise<{ path: string; bytes: Uint8Array }> {
  const files = await openPackage(file.name, file.version), asked = file.path?.replace(/^\/+/, '')
  let at = asked
  if (!at) {
    const pkg = JSON.parse(new TextDecoder().decode(files.get('package.json'))) as { exports?: Exports; module?: string; main?: string }
    const top = pkg.exports && typeof pkg.exports === 'object' && '.' in pkg.exports ? pkg.exports['.'] : pkg.exports
    at = (pick(top) ?? pkg.module ?? pkg.main ?? 'index.js').replace(/^\.\//, '')
  }
  for (const p of [at, `${at}.js`, `${at}/index.js`]) { const bytes = files.get(p); if (bytes) return { path: p, bytes } }
  throw new Error(`${file.name}@${file.version} has no file ${at}.`)
}

/** The newest release, or the newest one already here when npm cannot be reached. */
export async function latestPackageVersionBlock(name: string): Promise<string> {
  try { return (await ask(name, 'latest')).version } catch (e) {
    const here = (() => { try { return fs.readdirSync(kept(name)).filter((f) => f.endsWith('.tgz')).map((f) => f.slice(0, -4)) } catch { return [] } })()
    const newest = here.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop()
    if (newest) return newest
    throw new Error(`npm cannot be reached to ask for the latest ${name}: ${(e as Error).message}`)
  }
}
