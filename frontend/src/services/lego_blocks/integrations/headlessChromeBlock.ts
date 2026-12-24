// A headless Chrome driven over its debugging socket, for checks that have to
// look at a page. Node only. Used by `thinkspc drawing check` and by
// scripts/model-diagram-check.mjs. It starts its own Chrome with a profile of
// its own and stops only that one.

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

export function findChromeBlock(given = process.env.CHROME_BIN ?? ''): string {
  if (given) return given
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  if (existsSync(cache)) for (const d of readdirSync(cache).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) {
    const p = join(cache, d, `chrome-mac-${process.arch}`, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
    if (existsSync(p)) return p
  }
  const apps = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium']
  const app = apps.find((p) => existsSync(p))
  if (app) return app
  throw new Error('No Chrome found. Install Google Chrome, or name one with --chrome <path>.')
}

export type CdpParams = Record<string, unknown>
export interface HeadlessChromeBlock {
  cdp: <T = Record<string, unknown>>(method: string, params?: CdpParams) => Promise<T>
  on: (method: string, told: (params: never) => void) => void
  /** Run a script in the page and get its value. A page that never answers is an error after `ms`. */
  js: <T = unknown>(expression: string, ms?: number) => Promise<T>
  close: () => Promise<void>
}

const CALL_LIMIT = 40000, PICTURE_LIMIT = 12000
/** Chrome stopped giving pictures, as a sleeping display can make it. */
export class ChromePictureStalledError extends Error {}
/** A time limit that counts only while the computer is awake: one that sleeps half way through a check is not a page that hangs. */
const awakeLimit = (ms: number, late: () => void): (() => void) => {
  let left = Math.ceil(ms / 500)
  const t = setInterval(() => { if (--left <= 0) { clearInterval(t); late() } }, 500)
  t.unref()
  return () => clearInterval(t)
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A socket once it is open; undefined when it failed or did not open in `ms`. */
export const openSocketBlock = (url: string, ms = 8000): Promise<WebSocket | undefined> => new Promise((done) => {
  const ws = new WebSocket(url)
  const stop = awakeLimit(ms, () => { ws.onopen = ws.onerror = null; try { ws.close() } catch { /* it never opened */ } done(undefined) })
  ws.onopen = () => { stop(); done(ws) }
  ws.onerror = () => { stop(); done(undefined) }
})

export async function openHeadlessChromeBlock(o: { width: number; height: number; scale?: number; chrome?: string; args?: string[]; /** Draw without the graphics chip: slower, but it works while the display sleeps. */ software?: boolean }): Promise<HeadlessChromeBlock> {
  const profile = mkdtempSync(join(tmpdir(), 'thinking-space-chrome-'))
  // a chosen --chrome may be a small script that adds its own flags, so it is run as it is
  const chrome = spawn(findChromeBlock(o.chrome), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${o.width},${o.height}`, `--force-device-scale-factor=${o.scale ?? 2}`,
    '--hide-scrollbars', '--no-first-run', ...(o.software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader'] : process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', ...(o.args ?? []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], cwd: profile })
  // stopped half way (Ctrl+C, a time limit), it takes its Chrome with it
  const drop = () => { chrome.kill('SIGKILL') }
  const stop = () => { drop(); process.exit(130) }
  process.once('exit', drop); process.once('SIGINT', stop); process.once('SIGTERM', stop)
  const clean = async () => {
    process.off('exit', drop); process.off('SIGINT', stop); process.off('SIGTERM', stop)
    const gone = new Promise((done) => { if (chrome.exitCode !== null) done(0); else chrome.once('exit', done) })
    chrome.kill()
    await Promise.race([gone, sleep(5000)])
    // its helpers may still be writing the profile as it closes: a leftover temporary folder is not a failed check
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* the system clears it */ }
  }
  try {
    const wsUrl = await new Promise<string>((ok, bad) => {
      let buf = ''
      chrome.stderr!.on('data', (d: Buffer) => { buf += d.toString(); const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) ok(m[1]) })
      chrome.on('error', bad)
      chrome.on('exit', () => bad(new Error(`Chrome exited early:\n${buf.slice(-600)}`)))
      setTimeout(() => bad(new Error('Chrome did not start in 20 s')), 20000).unref()
    })
    const port = new URL(wsUrl).port
    let page: { type: string; webSocketDebuggerUrl: string } | undefined
    // the first page can take a moment to be listed
    for (let tries = 0; tries < 40 && !page; tries++) {
      page = ((await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(10000) })).json()) as { type: string; webSocketDebuggerUrl: string }[]).find((t) => t.type === 'page')
      if (!page) await sleep(250)
    }
    if (!page) throw new Error('Chrome opened no page.')
    // now and then a connection to a Chrome just started never opens: it is tried again, not waited on for good
    let ws: WebSocket | undefined
    for (let tries = 0; tries < 3 && !ws; tries++) ws = await openSocketBlock(page.webSocketDebuggerUrl)
    if (!ws) throw new Error('Chrome started, but its debugging connection did not open.')
    const socket = ws
    let seq = 0
    const waiting = new Map<number, [(v: never) => void, (e: Error) => void]>(), told = new Map<string, ((params: never) => void)[]>()
    socket.onmessage = (m) => {
      const msg = JSON.parse(String(m.data)) as { id?: number; method?: string; params?: never; result?: never; error?: { message: string } }
      if (msg.id) { const w = waiting.get(msg.id); waiting.delete(msg.id); if (msg.error) w?.[1](new Error(msg.error.message)); else w?.[0](msg.result!) }
      else if (msg.method) for (const f of told.get(msg.method) ?? []) f(msg.params!)
    }
    const cdp = <T>(method: string, params: CdpParams = {}) => new Promise<T>((ok, bad) => {
      const id = ++seq
      // a page can keep Chrome from ever answering: say which call, instead of waiting for good
      const picture = method === 'Page.captureScreenshot', limit = picture && !o.software ? PICTURE_LIMIT : CALL_LIMIT
      const done = awakeLimit(limit, () => { waiting.delete(id); bad(new (picture ? ChromePictureStalledError : Error)(`Chrome did not answer ${method} in ${limit / 1000} s.`)) })
      waiting.set(id, [(v) => { done(); ok(v) }, (e) => { done(); bad(e) }])
      socket.send(JSON.stringify({ id, method, params }))
    })
    return {
      cdp,
      on(method, f) { told.set(method, [...(told.get(method) ?? []), f]) },
      async js<T>(expression: string, ms = 20000) {
        let done = () => {}
        const late = new Promise<never>((_, bad) => { done = awakeLimit(ms, () => bad(new Error(`The page did not answer in ${Math.round(ms / 1000)} s.`))) })
        const r = await Promise.race([cdp<{ result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), late]).finally(() => done())
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return r.result.value
      },
      async close() { socket.close(); await clean() },
    }
  } catch (e) { await clean(); throw e }
}
