// @vitest-environment jsdom
// A vault HTML page in a sandboxed frame (web, iPhone, iPad) asks for the files beside it.
// The page is untrusted. What could go wrong, each with its test below:
//   1. a hostile page asks for what is above its folder, hidden, absolute, encoded, or in a linked folder
//   2. a message forged by another window, by a frame inside the page, or by a site the frame went to
//   3. a link in the folder that leads out of it
//   4. flooding: many questions at once, questions without end, the whole folder in a loop
//   5. a file too large for memory, or one that grows while it is read
//   6. timing: an answer after the frame has gone on to another page, or after another vault was opened
//   7. the sandbox weakened, or the page told more than a file's bytes
//   8. a page made to hold the app up while the script is put in
import * as nodeFs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import LiveHtmlPageBlock from '@/components/lego_blocks/integrations/LiveHtmlPageBlock'
import { frameSiblingReaderBlock } from '@/services/lego_blocks/integrations/frameSiblingReaderBlock'
import {
  FRAME_SIBLING_LIMITS_BLOCK as LIMITS, FRAME_SIBLING_MESSAGE_BLOCK, frameSiblingFolderBlock, frameSiblingPartsBlock, withFrameSiblingFetchBlock,
} from '@/services/lego_blocks/units/frameSiblingFilesBlock'
import { untilBlock } from './helpers/untilBlock'

const app = vi.hoisted(() => ({ electron: false, vault: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...(await real<object>()), isElectron: () => app.electron, getVaultFS: () => app.vault }))

const text = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes)
const utf8 = (words: string) => new TextEncoder().encode(words)

/** A real folder, answered as the iPhone does: a link is listed as a file and has its own size, and a read follows it. */
function phoneVault(root: string): VaultFS {
  const at = (p: string) => path.join(root, p)
  const gone = (error: unknown): never => { throw Object.assign(new Error('no such file'), { cause: error }) }
  return {
    list: async (p: string) => {
      const all = nodeFs.readdirSync(at(p), { withFileTypes: true }).filter(e => !e.name.startsWith('.'))
      return { files: all.filter(e => !e.isDirectory()).map(e => e.name), folders: all.filter(e => e.isDirectory()).map(e => e.name) }
    },
    stat: async (p: string) => { try { const s = nodeFs.lstatSync(at(p)); return { size: s.size, mtime: 0, isDirectory: s.isDirectory() } } catch (e) { return gone(e) } },
    exists: async (p: string) => nodeFs.existsSync(at(p)),
    isMissing: async (p: string) => !nodeFs.existsSync(at(p)),
    readBytes: async (p: string) => new Uint8Array(nodeFs.readFileSync(at(p))),
  } as unknown as VaultFS
}

/** A vault in memory whose sizes and moments the test decides. */
function madeUpVault(over: Partial<VaultFS> = {}): VaultFS {
  return {
    list: async () => ({ files: [], folders: [] }), exists: async () => true, isMissing: async () => false,
    stat: async () => ({ size: 2, mtime: 0 }), readBytes: async () => utf8('ok'), ...over,
  } as unknown as VaultFS
}

let tmp = '', vault: VaultFS
beforeAll(() => {
  tmp = nodeFs.realpathSync(nodeFs.mkdtempSync(path.join(os.tmpdir(), 'ts-siblings-')))
  const put = (p: string, words: string) => { nodeFs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); nodeFs.writeFileSync(path.join(tmp, p), words) }
  put('vault/draw/atlas.html', '<p>atlas</p>')
  put('vault/draw/atlas.body.js', 'window.body = 1')
  put('vault/draw/my data.json', '{"a":1}')
  put('vault/draw/parts/deep/bone.json', '{"bone":2}')
  put('vault/draw/.git/config', 'SECRET')
  put('vault/draw/.env', 'SECRET')
  put('vault/draw/parts/.obsidian/x.json', 'SECRET')
  put('vault/note.md', 'SECRET')
  put('vault/.git/config', 'SECRET')
  put('vault/draw-too/note.md', 'SECRET')
  put('outside.txt', 'SECRET')
  put('outside/secret.txt', 'SECRET')
  nodeFs.symlinkSync('../note.md', path.join(tmp, 'vault/draw/up.md'))
  nodeFs.symlinkSync(path.join(tmp, 'outside.txt'), path.join(tmp, 'vault/draw/out.txt'))
  nodeFs.symlinkSync(path.join(tmp, 'outside'), path.join(tmp, 'vault/draw/outdir'))
  vault = phoneVault(path.join(tmp, 'vault'))
})
afterAll(() => nodeFs.rmSync(tmp, { recursive: true, force: true }))
afterEach(() => { cleanup(); app.electron = false; vi.restoreAllMocks() })

const ask = (asked: unknown, fs = vault, page = 'draw/atlas.html') => frameSiblingReaderBlock(fs, page)!(asked)

describe('what a page is given', () => {
  it('a file beside it and one in a folder below, byte for byte, with its kind', async () => {
    const own = await ask('./atlas.body.js')
    expect(own).toMatchObject({ type: 'text/javascript' })
    expect(Object.keys(own).sort()).toEqual(['bytes', 'type'])
    expect(text((own as { bytes: ArrayBuffer }).bytes)).toBe('window.body = 1')
    for (const same of ['my data.json', 'my%20data.json', './my data.json?v=3#x'])
      expect(text((await ask(same) as { bytes: ArrayBuffer }).bytes)).toBe('{"a":1}')
    expect(text((await ask('parts/deep/bone.json') as { bytes: ArrayBuffer }).bytes)).toBe('{"bone":2}')
    expect(text((await ask('draw/atlas.body.js', vault, 'top.html') as { bytes: ArrayBuffer }).bytes)).toBe('window.body = 1')
  })
  it('only the file, when the bytes read lie inside a larger piece of memory', async () => {
    const around = utf8('SECRETokSECRET')
    const got = await ask('a.txt', madeUpVault({ readBytes: async () => around.subarray(6, 8) })) as { bytes: ArrayBuffer }
    expect(text(got.bytes)).toBe('ok')
  })
  it('"missing" for a file that is not there, and for a folder', async () => {
    for (const none of ['nope.js', 'parts', 'nowhere/x.js']) expect(await ask(none)).toEqual({ missing: true })
  })
  it('nothing, for a linked page, one outside the vault, or a path that is not plain', () => {
    for (const page of ['@linked/id/a.html', '@linked-code/id/a.html', '/Users/me/a.html', '../a.html', 'a/../../b.html', 'a//b.html', 'a\\b.html', 'a\0.html', '', null])
      expect(frameSiblingFolderBlock(page)).toBeNull()
    expect(frameSiblingFolderBlock('.html-parts/jet/jet.html')).toBe('.html-parts/jet')
  })
})

describe('1. a path that leads anywhere else is refused, before the disk is asked', () => {
  const refused = [
    '..', '../note.md', './../note.md', 'parts/../../note.md', 'parts/../atlas.body.js', '%2e%2e/note.md', '%2E%2E%2Fnote.md', '..%2fnote.md', '.%2e/note.md', 'parts%2f..%2f..%2fnote.md',
    '%252e%252e/note.md', '%252e%252e%252fnote.md', '..\\note.md', 'parts\\..\\..\\note.md', '%5c..%5cnote.md', '/etc/passwd', '//evil.example/x', '/note.md', '%2fetc/passwd',
    'a\0.js', 'a%00.js', 'a\n.js', 'a%0a.js', 'a%7f.js', 'a%c2%85.js', '%', '%zz', '%c0%ae%c0%ae/note.md',
    '.git/config', '.env', 'parts/.obsidian/x.json', '%2egit/config', '%2Egit/config', ' .git/config', '\u200b.git/config', '.\u200b./note.md', '\u200d', '...', '%2e/atlas.body.js',
    '', '.', './', 'parts/', 'parts//deep/bone.json', '?x', '#x', '@linked/papers/x.pdf', '@linked-code/repo/x.ts', './@linked-code/repo/x.ts', 'x'.repeat(LIMITS.pathLength + 1),
    null, undefined, 7, {}, ['atlas.body.js'], { toString: () => 'atlas.body.js' },
  ]
  it.each(refused.map(p => [JSON.stringify(p)?.slice(0, 60) ?? 'undefined', p] as const))('%s', async (_name, asked) => {
    const touched = vi.fn(() => Promise.reject(new Error('the disk was asked')))
    const answer = await ask(asked, { list: touched, stat: touched, exists: touched, readBytes: touched, isMissing: touched } as unknown as VaultFS, 'atlas.html')
    expect(Object.keys(answer)).toEqual(['refused'])
    expect(touched).not.toHaveBeenCalled()
  })

  it('1,000 made-up paths never give a file from outside, nor a hidden one', async () => {
    let seed = 20261224
    const pick = <T,>(from: readonly T[]): T => from[(seed = (seed * 1103515245 + 12345) % 2147483648) % from.length]
    const pieces = ['..', '.', '%2e', '%2E%2e', '%252e', '/', '/', '/', '//', '%2f', '%5c', '\\', '\0', '%00', '\u200b', '\uff0e', '\u2024', ' ', '%20', '?', '#', ':', '~', '@linked/',
      './', 'parts/', 'deep/', './atlas.body.js', 'parts/deep/bone.json', 'my%20data.json', 'parts', 'deep', 'bone.json', 'atlas.body.js', 'atlas.body.js', 'note.md', 'draw', 'draw-too', '.git', 'config', '.env', '.obsidian', 'x.json', 'outside.txt', 'outdir', 'secret.txt', 'up.md', 'out.txt', 'vault', 'etc/passwd', tmpdirName()] as const
    const home = path.join(tmp, 'vault/draw')
    let given = 0, allowed = 0
    const paths = Array.from({ length: 1000 }, () => Array.from({ length: 1 + pick([0, 1, 2, 3, 4, 5, 6]) }, () => pick(pieces)).join(''))
    for (const one of paths) {
      const found = frameSiblingPartsBlock(one)
      if ('parts' in found) {
        allowed += 1
        const real = path.resolve(home, found.parts.join('/'))
        expect(real.startsWith(`${home}/`), JSON.stringify(one)).toBe(true)
        expect(path.relative(home, real).split('/').some(part => part.startsWith('.')), JSON.stringify(one)).toBe(false)
      }
      const answer = await ask(one)
      if ('bytes' in answer) { given += 1; expect(text(answer.bytes), JSON.stringify(one)).not.toContain('SECRET') }
      else expect(JSON.stringify(answer)).not.toMatch(/ts-siblings|draw\/|SECRET/)
    }
    // the made-up paths are worth something: some were let through, and some of those are files
    expect(allowed).toBeGreaterThan(50)
    expect(given).toBeGreaterThan(5)
  })
})
function tmpdirName() { return os.tmpdir() }

describe('3. links', () => {
  it('a link to a file or a folder outside is not followed, where the platform would', async () => {
    expect(nodeFs.readFileSync(path.join(tmp, 'vault/draw/up.md'), 'utf8')).toBe('SECRET')
    for (const link of ['up.md', 'out.txt']) expect(await ask(link)).toHaveProperty('refused')
    expect(await ask('outdir/secret.txt')).toEqual({ missing: true })
  })
})

describe('4. flooding', () => {
  it('reads two at a time, and refuses past eight unanswered', async () => {
    let now = 0, most = 0
    const letGo: Array<() => void> = []
    const slow = madeUpVault({ readBytes: async () => { now += 1; most = Math.max(most, now); await new Promise<void>(r => letGo.push(r)); now -= 1; return utf8('ok') } })
    const read = frameSiblingReaderBlock(slow, 'draw/a.html')!
    const all = Array.from({ length: LIMITS.inFlight + 5 }, (_, i) => read(`${i}.js`))
    for (const extra of await Promise.all(all.slice(LIMITS.inFlight))) expect(extra).toEqual({ refused: 'Too many files asked for at once.' })
    for (let i = 0; i < LIMITS.inFlight; i++) (await untilBlock(() => { expect(letGo.length).toBeGreaterThan(0); return letGo.shift()! }))()
    for (const one of await Promise.all(all.slice(0, LIMITS.inFlight))) expect(one).toHaveProperty('bytes')
    expect(most).toBe(LIMITS.readsAtOnce)
    expect(await Promise.race([read('again.js'), untilBlock(() => { expect(letGo.length).toBe(1); letGo[0]() }).then(() => new Promise<never>(() => {}))])).toHaveProperty('bytes')
  })
  it('stops for good after so many questions, refused ones counted', async () => {
    const fs = madeUpVault(), reads = vi.spyOn(fs, 'readBytes')
    const read = frameSiblingReaderBlock(fs, 'draw/a.html')!
    for (let i = 0; i < LIMITS.requests - 1; i++) await read('../x')
    expect(await read('a.js')).toHaveProperty('bytes')
    expect(await read('a.js')).toHaveProperty('refused')
    expect(reads).toHaveBeenCalledTimes(1)
  })
  it('stops after so many bytes, before reading the file that would pass it, also for files asked for together', async () => {
    // the sizes are said, not held: the bytes that come do not match, and what was asked for still counts
    const fs = madeUpVault({ stat: async () => ({ size: LIMITS.fileBytes, mtime: 0 }) }), reads = vi.spyOn(fs, 'readBytes')
    const read = frameSiblingReaderBlock(fs, 'draw/a.html')!
    for (let i = 0; i < 4; i++) await Promise.all(Array.from({ length: 5 }, () => read('big.bin')))
    expect(reads).toHaveBeenCalledTimes(LIMITS.totalBytes / LIMITS.fileBytes)
  })
})

describe('5. large files', () => {
  it('one over 20 MB is refused without being read, and exactly 20 MB is not', async () => {
    let size: number = LIMITS.fileBytes + 1
    const fs = madeUpVault({ stat: async () => ({ size, mtime: 0 }), readBytes: async () => new Uint8Array(size) }), reads = vi.spyOn(fs, 'readBytes')
    expect(await ask('big.bin', fs)).toEqual({ refused: 'This file is over 20 MB.' })
    size = NaN
    expect(await ask('big.bin', fs)).toHaveProperty('refused')
    expect(reads).not.toHaveBeenCalled()
    size = LIMITS.fileBytes
    expect((await ask('big.bin', fs) as { bytes: ArrayBuffer }).bytes.byteLength).toBe(LIMITS.fileBytes)
  })
  it('one that grew between the look and the read is refused', async () => {
    expect(await ask('log.txt', madeUpVault({ readBytes: async () => utf8('much more than two') }))).toEqual({ refused: 'This file changed while it was read, or is a link.' })
  })
  it('an error of the disk is said without its words, which hold the full path', async () => {
    const failing = madeUpVault({ readBytes: () => Promise.reject(new Error('EACCES /Users/me/vault/draw/a.js')) })
    expect(await ask('a.js', failing)).toEqual({ refused: 'This file could not be read.' })
  })
})

// ---- the frame, the script in it and the app together

let blobs: Blob[] = []
URL.createObjectURL = (blob) => { blobs.push(blob as Blob); return `blob:page-${blobs.length}` }
URL.revokeObjectURL = () => {}

interface QuestionBlock { data: { tag: string; key: string; path: string }; ports: readonly MessagePort[] }
type FetchBlock = (input: unknown, init?: RequestInit) => Promise<Response>

/** Runs the script the page was given, as the page would. `post` is what reaches the app. */
function runScript(html: string, post: (question: QuestionBlock) => void, base = 'blob:null/1') {
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]
  const real = vi.fn(async () => new Response('the web'))
  const win = { fetch: real as FetchBlock, parent: { postMessage: (data: QuestionBlock['data'], _to: string, ports: MessagePort[]) => post({ data, ports }) } }
  const remove = vi.fn()
  new Function('window', 'parent', 'document', script)(win, win.parent, { baseURI: base, currentScript: { remove } })
  expect(remove).toHaveBeenCalled()
  return { fetch: win.fetch, real }
}
const say = (question: QuestionBlock, source: unknown) => dispatchEvent(Object.assign(new Event('message'), question, { source }))

async function shownPage(page = '<!doctype html><p>a page</p>', at: string | null = 'draw/atlas.html') {
  blobs = []
  app.vault = vault
  const view = render(<LiveHtmlPageBlock html={page} path={at ?? undefined} title="t" />)
  const frame = view.container.querySelector('iframe')!
  const read = (blob: Blob) => new Promise<string>(done => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsText(blob) })
  return { view, frame, html: await read(blobs[0]), htmlNow: () => read(blobs[blobs.length - 1]) }
}

describe('a page in the frame', () => {
  it('fetches a file beside it as text, json, bytes and a blob; 404 for none; an error for a refusal', async () => {
    const { frame, html } = await shownPage()
    const { fetch } = runScript(html, q => say(q, frame.contentWindow))
    const body = await fetch('./atlas.body.js')
    expect([body.ok, body.status, body.headers.get('content-type')]).toEqual([true, 200, 'text/javascript'])
    expect(await body.text()).toBe('window.body = 1')
    expect(await (await fetch('parts/deep/bone.json')).json()).toEqual({ bone: 2 })
    expect((await (await fetch('my data.json')).arrayBuffer()).byteLength).toBe(7)
    expect((await (await fetch('my data.json')).blob()).type).toBe('application/json')
    const none = await fetch('nope.js')
    expect([none.ok, none.status]).toEqual([false, 404])
    await expect(fetch('../note.md')).rejects.toThrow(/its own folder/)
    await expect(fetch('atlas.body.js', { method: 'POST' })).rejects.toThrow(/only be read/)
  })
  it('asks for many at once without passing the limit itself', async () => {
    const { frame, html } = await shownPage()
    const { fetch } = runScript(html, q => say(q, frame.contentWindow))
    const all = await Promise.all(Array.from({ length: 60 }, () => fetch('atlas.body.js')))
    expect(all.every(one => one.ok)).toBe(true)
  })
  it('gives up a question that was called off, and goes on with the next', async () => {
    const { frame, html } = await shownPage()
    const { fetch } = runScript(html, q => say(q, frame.contentWindow))
    const off = new AbortController()
    const waiting = Array.from({ length: 20 }, () => fetch('atlas.body.js', { signal: off.signal }).then(() => 'came', () => 'off'))
    off.abort()
    expect(new Set(await Promise.all(waiting))).toEqual(new Set(['off']))
    expect((await fetch('atlas.body.js')).ok).toBe(true)
  })
  it('leaves every other address to the browser, and all of them once the page names a <base>', async () => {
    const post = vi.fn()
    const page = runScript(withFrameSiblingFetchBlock('', 'k'), post)
    for (const other of ['https://example.com/x.json', 'data:text/plain,x', 'blob:null/2', new URL('https://example.com/')]) await page.fetch(other)
    expect(page.real).toHaveBeenCalledTimes(4)
    const based = runScript(withFrameSiblingFetchBlock('', 'k'), post, 'https://cdn.example/')
    await based.fetch('./x.json')
    expect(based.real).toHaveBeenCalledTimes(1)
    expect(post).not.toHaveBeenCalled()
  })
})

describe('2. who is answered', () => {
  const question = (key: string, path = 'atlas.body.js') => {
    const { port1, port2 } = new MessageChannel(), heard = vi.fn()
    port1.onmessage = e => heard(e.data)
    return { heard, close: () => port1.close(), message: { data: { tag: FRAME_SIBLING_MESSAGE_BLOCK, key, path }, ports: [port2] } }
  }
  const keyOf = (html: string) => /key: "([0-9a-f]{32})"/.exec(html)![1]
  /** Nothing came, though a proper question asked after it was answered. */
  const passedOver = async (one: ReturnType<typeof question>, frame: HTMLIFrameElement, key: string) => {
    const proper = question(key)
    say(proper.message, frame.contentWindow)
    await untilBlock(() => expect(proper.heard).toHaveBeenCalled())
    expect(one.heard).not.toHaveBeenCalled()
    one.close(); proper.close()
  }

  it('not another window, not a frame inside the page, not nobody', async () => {
    const { frame, html } = await shownPage()
    const inner = document.body.appendChild(document.createElement('iframe'))
    for (const source of [window, inner.contentWindow, null]) {
      const forged = question(keyOf(html))
      say(forged.message, source)
      await passedOver(forged, frame, keyOf(html))
    }
    inner.remove()
  })
  it('not the frame itself without the word of this page: it may have gone to another site', async () => {
    const { frame, html } = await shownPage()
    for (const key of ['', 'x', keyOf(withFrameSiblingFetchBlock('', '0'.repeat(32))), undefined as unknown as string]) {
      const stranger = question(key)
      say(stranger.message, frame.contentWindow)
      await passedOver(stranger, frame, keyOf(html))
    }
  })
  it('is not upset by messages that are no question', async () => {
    const { frame, html } = await shownPage()
    for (const data of [null, 'x', 7, [], {}, { tag: FRAME_SIBLING_MESSAGE_BLOCK }, { tag: FRAME_SIBLING_MESSAGE_BLOCK, key: keyOf(html), path: 'atlas.body.js' }])
      say({ data, ports: [] } as unknown as QuestionBlock, frame.contentWindow)
    const last = question(keyOf(html))
    await passedOver(question('x'), frame, keyOf(html))
    last.close()
  })
})

describe('6. timing', () => {
  it('answers to the port of the document that asked, never to the window, which may show another page by then', async () => {
    const { frame, html } = await shownPage()
    const toWindow = vi.spyOn(frame.contentWindow!, 'postMessage')
    const { fetch } = runScript(html, q => say(q, frame.contentWindow))
    await fetch('atlas.body.js')
    expect(toWindow).not.toHaveBeenCalled()
  })
  it('does not answer the page shown before, once the text has changed, nor after it is closed', async () => {
    const { view, frame, html, htmlNow } = await shownPage()
    const before = vi.fn(), old = runScript(html, q => say(q, frame.contentWindow))
    view.rerender(<LiveHtmlPageBlock html="<!doctype html><p>changed</p>" path="draw/atlas.html" title="t" />)
    const now = runScript(await htmlNow(), q => say(q, view.container.querySelector('iframe')!.contentWindow))
    void old.fetch('atlas.body.js').then(before, before)
    expect((await now.fetch('atlas.body.js')).ok).toBe(true)
    expect(before).not.toHaveBeenCalled()
    const reads = vi.spyOn(vault, 'readBytes')
    const window_ = view.container.querySelector('iframe')!.contentWindow
    view.unmount()
    const late = runScript(await htmlNow(), q => say(q, window_))
    void late.fetch('atlas.body.js')
    await new Promise(r => setTimeout(r, 5))
    expect(reads).not.toHaveBeenCalled()
  })
  it('stays with the vault it was opened from when another is opened', async () => {
    const { frame, html } = await shownPage()
    app.vault = madeUpVault({ readBytes: async () => utf8('the other vault') })
    const { fetch } = runScript(html, q => say(q, frame.contentWindow))
    expect(await (await fetch('atlas.body.js')).text()).toBe('window.body = 1')
  })
})

describe('7. the frame stays shut', () => {
  it('has the sandbox it always had, with files and without', async () => {
    for (const at of ['draw/atlas.html', null, '@linked/id/a.html']) {
      const { frame } = await shownPage(undefined, at)
      expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-forms allow-popups')
      cleanup()
    }
  })
  it('shows a page that gets no files, and every page in the desktop app, without the script', async () => {
    for (const at of [null, '@linked-code/id/a.html', '/Users/me/a.html']) {
      expect((await shownPage(undefined, at)).html).toBe('<!doctype html><p>a page</p>')
      cleanup()
    }
    app.electron = true
    const listens = vi.spyOn(window, 'addEventListener')
    const { container } = render(<LiveHtmlPageBlock html="<p>x</p>" title="t" path="draw/atlas.html" />)
    expect(container.querySelector('iframe')).toBeNull()
    expect(listens.mock.calls.filter(([name]) => name === 'message')).toHaveLength(0)
  })
})

describe('8. putting the script in', () => {
  const before = (html: string) => withFrameSiblingFetchBlock(html, 'k').split('<script>')[0]
  it('first of all, but after the doctype, which must stay first', () => {
    expect(before('<!DOCTYPE html><html><head><script src="a.js"></script></head></html>')).toBe('<!DOCTYPE html>')
    expect(before('\ufeff \n<!-- <head> --><!doctype html>\n<html>')).toBe('\ufeff \n<!-- <head> --><!doctype html>')
    for (const bare of ['<p>a piece</p>', '', '<!-- never closed <!doctype html>', '<!doctype', '<html><!doctype html>']) expect(before(bare)).toBe('')
  })
  it('takes no longer for a page written to hold it up', () => {
    const hostile = '<!---->'.repeat(200_000)
    expect(before(hostile)).toBe('')
  })
})
