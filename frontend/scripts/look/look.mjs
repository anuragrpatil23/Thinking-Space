#!/usr/bin/env node
// See the web app without a window: screenshots of its pages on the made-up vault, and a
// comparison of two sets of them. How a change is looked at before it ships (never a development
// Electron, never the live vault: docs/workflows/verify-a-change.md).
//
//   npm run look -- [page ...] [--vault small|full|big] [--dark] [--theme classic|kraft|ink|moon] [--mac] [--phone | --pad [--text SIZE]] [--landscape] [--width PIXELS] [--height PIXELS] [--motion] [--audit] [--keyboard] [--keys] [--names] [--contrast] [--solid] [--voiceover] [--empty] [--samples] [--references] [--home-canvas] [--add-files FILE.json] [--init-script FILE.js] [--url URL] [--out DIR] [--wait SECONDS]
//   npm run look -- sheet DIR               (every picture in DIR on one, DIR/sheet.png: look at that, not at each)
//   npm run look -- compare DIR_A DIR_B
//   npm run look -- soak [--minutes N]      (a long session: does memory climb round after round?)
//   npm run look -- explorer [--phone] [--url URL] [--throttle N]   (times the file list on folders of 500, 2,000 and 5,000)
//   npm run look -- typing [--url URL] [--profile short|long]   (times each key in a short note and in one of 5,000 lines: scripts/look/typingBench.mjs)
//   npm run look -- caret "route@Label" "CSS of the box" …   (does the cursor glide there? its place in every frame: scripts/look/caretCheck.mjs)
//   npm run look -- caret-place   (is the caret drawn in a plain field where the browser's own would be? against pictures: scripts/look/caretPlaceCheck.mjs)
//   npm run look -- activity --add-files FIXTURE.json [--shots DIR] [--out FILE]   (the AI activity page on long ranges: scripts/look/aiActivityBench.mjs)
//   npm run look -- swap FROM TO [--home-canvas] [--phone]   (is a switch an instant swap? every frame looked at: scripts/look/swapCheck.mjs)
//   npm run look -- switch [--url URL] [--throttle N] [--out FILE] [--add-files FILE] [--phone]   (times every switch between the rail's places, and counts the work; "tab/x@Label" also times a step inside one)
//
// --mac gives the shell the Mac app's colours (its frame and panels). The system's blur behind the
// frame does not exist in a browser, so a flat grey stands in for it: judge the wash, not the blur.
//
// --width is the window's width (1440 without it): look at 1130 and 1600 too. --height shows more of a long page at once. --motion leaves the app's transitions and
// animations on, which are off otherwise so that two runs compare: for judging or timing a movement.
// --pad is --phone for an upright iPad (820x1180). --text is the system's text size on either, by the Simulator's names (extra-extra-large, accessibility-large …). --audit lists what a thumb runs into on each page
// (touchAudit.mjs). --keyboard draws the on-screen keyboard while a field has the focus. --empty opens a folder with nothing in it.
// --keys goes through each page with Tab and lists what a person without a mouse cannot see, name or reach (keyAudit.mjs).
//
// --init-script runs a file in the page before the app's own code, such as a stand-in for something only the desktop app answers.
//
// A page is a route, as in the address bar after /thinking-space/: "" (Home), thinking-space,
// or route@Label to click the element reading Label once it has loaded (settings@About; chain more @Labels, and
// drop:, menu:, type:, see:, on:, hold: and tap: from steps.mjs); settings, ai-activity, si-research … Without --url it starts its own dev server on a spare port
// and stops it after. The vault is written into the headless browser's own private folder (OPFS)
// and handed to the app exactly as a folder picked by hand is, so the app runs its normal web path.
// Chrome runs headless with a throwaway profile: nothing opens on the screen and nothing is shared
// with the person's own Chrome.

/* global window, indexedDB, localStorage, Image, OffscreenCanvas, document, MutationObserver, atob -- used inside page.evaluate, which runs in the browser */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { makeFixtureVault } from './fixtureVault.mjs'
import { makeFullVault } from './fullVault.mjs'
import { benchExplorer } from './explorerBench.mjs'
import { sheet } from './sheet.mjs'
import { soak } from './soak.mjs'
import { benchSwitches } from './switchBench.mjs'
import { benchTyping } from './typingBench.mjs'
import { checkStill } from './stillCheck.mjs'
import { walkTyping } from './typingWalk.mjs'
import { checkCaret } from './caretCheck.mjs'
import { checkCaretPlaces } from './caretPlaceCheck.mjs'
import { benchSearch } from './searchBench.mjs'
import { benchAiActivity } from './aiActivityBench.mjs'
import { checkSwap } from './swapCheck.mjs'
import { loadedTwice } from './twiceLoaded.mjs'
import { standInKeyboard, touchAudit } from './touchAudit.mjs'
import { auditText } from './textAudit.mjs'
import { auditNames } from './namesAudit.mjs'
import { keyAudit } from './keyAudit.mjs'
import { addedFiles, appAddress, assertAppAt, routeSteps, takeStep } from './steps.mjs'

/** What Apple's body font measures at each of the system's text sizes. */
const SYSTEM_TEXT_SIZES = { 'extra-small': 14, small: 15, medium: 16, large: 17, 'extra-large': 19, 'extra-extra-large': 21, 'extra-extra-extra-large': 23, 'accessibility-medium': 28, 'accessibility-large': 33, 'accessibility-extra-large': 40, 'accessibility-extra-extra-large': 47, 'accessibility-extra-extra-extra-large': 53 }
function systemTextSize(name = 'large') {
  if (!(name in SYSTEM_TEXT_SIZES)) throw new Error(`--text is one of ${Object.keys(SYSTEM_TEXT_SIZES).join(', ')}`)
  return SYSTEM_TEXT_SIZES[name]
}

const FRONTEND = resolve(new URL('../..', import.meta.url).pathname)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function pixelsOf(name, said) {
  const pixels = Number(said)
  if (!Number.isInteger(pixels) || pixels < 200) throw new Error(`${name} takes a number of pixels, such as 1130 (not "${said}")`)
  return pixels
}

function parseArgs(argv) {
  const opts = { pages: [], vault: 'small', dark: false, url: null, out: null, wait: 4 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--vault') opts.vault = argv[++i]
    else if (a === '--dark') opts.dark = true
    else if (a === '--theme') opts.theme = argv[++i]
    else if (a === '--mac') opts.mac = true
    else if (a === '--phone') opts.phone = true
    else if (a === '--text') opts.text = argv[++i]
    else if (a === '--pad') opts.pad = true
    else if (a === '--keyboard') opts.keyboard = true
    else if (a === '--landscape') opts.landscape = true
    else if (a === '--width') opts.width = pixelsOf(a, argv[++i])
    else if (a === '--height') opts.height = pixelsOf(a, argv[++i])
    else if (a === '--motion') opts.motion = true
    else if (a === '--audit') opts.audit = true
    else if (a === '--keys') opts.keys = true
    else if (a === '--names') opts.names = true
    else if (a === '--contrast') opts.contrast = true
    else if (a === '--solid') opts.solid = true
    else if (a === '--voiceover') opts.voiceover = true
    else if (a === '--empty') opts.empty = true
    else if (a === '--samples') opts.samples = true
    else if (a === '--references') opts.samples = opts.references = true
    else if (a === '--add-files') opts.addFiles = resolve(argv[++i])
    else if (a === '--init-script') opts.initScript = { path: resolve(argv[++i]) }
    else if (a === '--url') opts.url = appAddress(argv[++i])
    else if (a === '--out') opts.out = resolve(argv[++i])
    else if (a === '--wait') opts.wait = Number(argv[++i])
    else if (a === '--minutes') opts.minutes = Number(argv[++i])
    else if (a === '--walks') opts.walks = Number(argv[++i])
    else if (a === '--from') opts.from = Number(argv[++i])
    else if (a === '--census') opts.census = true
    else if (a === '--shots') opts.shots = resolve(argv[++i])
    else if (a === '--extra') opts.addFiles = resolve(argv[++i]) // the switch bench's older name for --add-files
    else if (a === '--profile') opts.profile = argv[++i]
    else if (a === '--why') opts.why = argv[++i]
    else if (a === '--first-only') opts.firstOnly = true
    else if (a === '--roots') opts.roots = true
    else if (a === '--throttle') opts.throttle = Number(argv[++i])
    else if (a === '--stills') opts.stills = resolve(argv[++i])
    else if (a === '--home-canvas') opts.homeCanvas = true
    else if (a === '--scroll') opts.scroll = Number(argv[++i])
    else opts.pages.push(a.replace(/^\//, ''))
  }
  if (opts.pages.length === 0) opts.pages = ['', 'thinking-space', 'settings']
  return opts
}

/** A port nobody is on: on a fixed one, two runs in two worktrees met, and the second pictured the first one's code. */
const freePort = () => new Promise((res, rej) => {
  const probe = createServer().once('error', rej).listen(0, () => { const { port } = probe.address(); probe.close(() => res(port)) })
})

async function startDevServer(references = false) {
  const port = await freePort()
  const server = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { cwd: FRONTEND, stdio: 'ignore', detached: true, env: { ...process.env, TS_VITE_CACHE_DIR: '.cache/vite-look', ...(references ? { SHOW_REFERENCE_TABS: '1' } : {}) } })
  const url = `http://localhost:${port}/thinking-space`
  const started = Date.now()
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${url}/`)).ok) { console.log(`dev server: up in ${Date.now() - started} ms`); return { url, stop: () => { try { process.kill(-server.pid) } catch { /* gone */ } } } } } catch { /* not up yet */ }
    await sleep(250)
  }
  try { process.kill(-server.pid) } catch { /* gone */ }
  throw new Error(`The dev server did not come up on port ${port}.`)
}

/** Write the vault into the page's private folder and hand it to the app as its picked folder. */
async function seedVault(page, files) {
  const BATCH = 400
  for (let at = 0; at < Math.max(files.length, 1); at += BATCH) { // once for an empty folder too
    await page.evaluate(async ({ batch, first }) => {
      const root = await navigator.storage.getDirectory()
      if (first) { try { await root.removeEntry('look-vault', { recursive: true }) } catch { /* none yet */ } }
      const vault = await root.getDirectoryHandle('look-vault', { create: true })
      for (const file of batch) {
        const parts = file.path.split('/')
        let dir = vault
        for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true })
        const writable = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable()
        await writable.write(file.base64 ? Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0)) : file.text)
        await writable.close()
      }
    }, { batch: files.slice(at, at + BATCH), first: at === 0 })
  }
  // The same database, store and key browserVaultFsBlock.ts keeps a picked folder under.
  await page.evaluate(async () => {
    const vault = await (await navigator.storage.getDirectory()).getDirectoryHandle('look-vault')
    await new Promise((res, rej) => {
      const req = indexedDB.open('ltm-fs-handles', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('handles')
      req.onerror = () => rej(req.error)
      req.onsuccess = () => {
        const tx = req.result.transaction('handles', 'readwrite')
        tx.objectStore('handles').put(vault, 'vault-root')
        tx.oncomplete = res
        tx.onerror = () => rej(tx.error)
      }
    })
    localStorage.setItem('ltm-vault-root', 'browser-fs')
  })
}

/** Runs in the page: a file written a moment ago says when the made-up vault last changed it, so that pages which order by that have a year to show. */
function keptTimes(times) {
  if (!window.FileSystemFileHandle) return // a frame that failed to load has none
  const { getFile } = window.FileSystemFileHandle.prototype
  let vault = null
  window.FileSystemFileHandle.prototype.getFile = async function () {
    const file = await getFile.call(this)
    vault ??= navigator.storage.getDirectory().then((root) => root.getDirectoryHandle('look-vault'))
    const path = await vault.then((root) => root.resolve(this)).catch(() => null)
    const at = path && times[path.join('/')]
    if (at) Object.defineProperty(file, 'lastModified', { value: at })
    return file
  }
}

/** A headless page on the made-up vault, set up so two runs of unchanged code look the same. */
async function openSession(opts) {
  if (opts.url) await assertAppAt(opts.url)
  const own = opts.url ? null : await startDevServer(opts.references)
  const base = opts.url ?? own.url
  const browser = await chromium.launch({ channel: 'chrome', headless: true, ...(opts.scrollBars && { ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--disable-features=OverlayScrollbar'] }) })
  // The same picture every run: reduced motion, one fixed morning, and random numbers from a fixed
  // seed (Home's stars and moments are random), so `compare` sees only what a change did.
  // --phone: an iPhone 14 screen. The app takes an iPhone user agent at phone width as a handset
  // (App.tsx iPhoneHandsetMode), and the dev server lays the app out as the iOS app (uiLayoutOrch.ts
  // lookAsIosSurface), so the phone layouts run. The native dock and top veil do not exist in a
  // browser, so it also fakes the safe areas (59pt top, 34pt bottom) to show where they fall.
  const device = opts.phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
    : opts.pad
      ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
      : { viewport: { width: 1440, height: 900 } }
  if (opts.landscape) device.viewport = { width: device.viewport.height, height: device.viewport.width }
  device.viewport = { width: opts.width ?? device.viewport.width, height: opts.height ?? device.viewport.height }
  const context = await browser.newContext({ ...device, colorScheme: opts.dark ? 'dark' : 'light', reducedMotion: opts.motion ? 'no-preference' : 'reduce' })
  if (opts.phone || opts.pad) {
    await context.addInitScript((pad) => {
      window.__ltmLookIosSurface = true // uiLayoutOrch.ts: lay out as the iPhone app, dev server only
      // The native plugins (top chrome, inline web view) do not exist in a browser; their refusals are expected here.
      window.addEventListener('unhandledrejection', (event) => {
        if (/plugin is not implemented on web/.test(String(event.reason?.message ?? event.reason))) { event.preventDefault(); event.stopImmediatePropagation() }
      }, true)
      // CSS that reads env(safe-area-inset-*) through these variables sees the same faked insets.
      const safe = () => {
        const style = document.createElement('style')
        const [top, side, bottom] = pad ? [24, 0, 20] : window.innerWidth > window.innerHeight ? [0, 59, 21] : [59, 0, 34]
        style.textContent = `:root { --safe-area-inset-top: ${top}px !important; --safe-area-inset-bottom: ${bottom}px !important; --safe-area-inset-left: ${side}px !important; --safe-area-inset-right: ${side}px !important; }`
        document.head.append(style)
      }
      if (document.head) safe()
      else document.addEventListener('DOMContentLoaded', safe, { once: true })
    }, !!opts.pad)
  }
  await context.addInitScript((motion) => {
    let seed = 42
    Math.random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    if (motion) return
    // A fade caught half-way (the explorer's + and ⋯ appear on a transition) is not a change.
    const still = () => {
      const style = document.createElement('style')
      style.textContent = '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; }'
      document.head.append(style)
    }
    if (document.head) still()
    else document.addEventListener('DOMContentLoaded', still, { once: true })
  }, !!opts.motion)
  // Apple's own body font, whose size says the system's text size (useSystemTextSizeBlock), is not in a browser.
  if (opts.phone || opts.pad) await context.addInitScript((size) => {
    const say = () => document.head.append(Object.assign(document.createElement('style'), { textContent: `[data-ltm-system-text] { font-size: ${size}px !important; }` }))
    if (document.head) say()
    else document.addEventListener('DOMContentLoaded', say, { once: true })
  }, systemTextSize(opts.text))
  // What the iPhone's shell writes on the page for "Increase contrast" and "Reduce transparency" (themes/contrast.css).
  if (opts.contrast || opts.solid || opts.voiceover) await context.addInitScript((say) => {
    const set = () => Object.assign(document.documentElement.dataset, say)
    if (document.documentElement) set()
    else new MutationObserver((_, seen) => { if (document.documentElement) { set(); seen.disconnect() } }).observe(document, { childList: true })
  }, { ...(opts.contrast && { ltmContrast: 'more' }), ...(opts.solid && { ltmSolid: 'true' }), ...(opts.voiceover && { ltmVoiceover: 'true' }) })
  if (opts.keyboard) await context.addInitScript(standInKeyboard)
  if (opts.initScript) await context.addInitScript(opts.initScript)
  // --add-files FILE.json: more made-up files ({ "path": "text", ... }, or { "base64": "…" } for a PDF) on top of the fixture, such as a
  // private tab's folder, which the public fixture must not name.
  const extra = opts.addFiles ? addedFiles(opts.addFiles) : []
  const files = [...(opts.empty ? [] : opts.vault === 'full' ? makeFullVault() : makeFixtureVault(opts.vault)), ...extra, ...(opts.files ?? [])]
  if (opts.vault === 'full') await context.addInitScript(keptTimes, Object.fromEntries(files.map(({ path, at }) => [path, at ?? 0])))
  const page = await context.newPage()
  // A full vault opens a book half read, and the reader waits for time to pass: its clock starts at the same morning and runs.
  const morning = new Date('2026-12-18T09:00:00')
  if (opts.vault === 'full' && !opts.realClock) await page.clock.install({ time: morning })
  else if (!opts.realClock) await page.clock.setFixedTime(morning)
  const errors = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${String(e).slice(0, 200)}`))
  page.on('console', (m) => {
    // What a kit piece says to whoever builds with it, such as why it is drawn another way than asked
    if (m.type() === 'warning' && m.text().startsWith('[kit]')) console.log(`  ${m.text()}`)
    if (m.type() !== 'error') return
    // The browser says "Failed to load resource" without saying which: that is only in the message's place.
    const asked = m.text().startsWith('Failed to load resource') ? ` ${m.location().url}` : ''
    errors.push(`${page.url()}: ${m.text().slice(0, 200)}${asked.slice(0, 300)}`)
  })
  // Every address each opened page asked for; a page's own list starts again when it is loaded anew.
  let asked = []
  const twice = new Set()
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) asked = [] })
  page.on('request', (request) => { asked.push(request.url()); if (request.url().includes('/deps/')) for (const file of loadedTwice(asked)) twice.add(file) })
  const close = async () => { await browser.close(); own?.stop() }
  try {
    await page.goto(`${base}/`)
    const started = Date.now()
    await seedVault(page, files)
    // --samples: the example tabs, which every build hides until one is tried in Settings ▸ Your tabs.
    // --references: those, and the reference tabs, which no build lists at all.
    const examples = opts.vault === 'full' ? [] : ['example-interviews', 'example-asked-for', 'example-past-papers']
    if (opts.samples) await page.evaluate((shown) => localStorage.setItem('ltm-example-tabs-shown', JSON.stringify([...shown, 'starter-reading-list', 'starter-daily-log', 'starter-plants', 'starter-weather', 'starter-statements', 'starter-laptops', 'starter-kit-gallery'])), examples)
    // The app follows the hour of the day, not the system, unless told.
    if (opts.dark) await page.evaluate(() => localStorage.setItem('ltm-app-color-mode', 'dark'))
    if (opts.homeCanvas) await page.evaluate(() => localStorage.setItem('ltm-home-page-choice', 'canvas'))
    if (opts.theme) await page.evaluate((theme) => localStorage.setItem('ltm-app-theme', theme), opts.theme)
    console.log(`vault: ${files.length} made-up files (${opts.vault}) in ${Date.now() - started} ms`)
  } catch (error) {
    await close()
    throw error
  }
  const reportErrors = () => {
    if (twice.size) {
      console.log(`packages loaded twice (${twice.size}), which breaks the editor on some loads (viteCacheDir.ts):\n  ${[...twice].slice(0, 6).join('\n  ')}`)
      process.exitCode = 1
    }
    console.log(errors.length ? `page errors (${errors.length}):\n  ${[...new Set(errors)].slice(0, 12).join('\n  ')}` : 'page errors: none')
  }
  return { page, base, close, reportErrors }
}

/** A finger held on the element reading `label`, or on a place, for longer than a press and hold takes. */
async function holdHere(page, label, ms = 800) {
  const at = /^(\d+),(\d+)$/.exec(label)
  if (!at) await page.getByText(label, { exact: true }).first().scrollIntoViewIfNeeded({ timeout: 8000 })
  const box = at ? { x: Number(at[1]), y: Number(at[2]), width: 0, height: 0 } : await page.getByText(label, { exact: true }).first().boundingBox({ timeout: 8000 })
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] })
  await page.waitForTimeout(ms)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** `--wait`, and then until nothing on the page says it is still loading (LoadingStateBlock): a full vault on a busy Mac takes longer than an empty one. */
async function settled(page, seconds) {
  await page.waitForTimeout(seconds * 1000)
  const isLoading = () => [...document.querySelectorAll('[role="status"][aria-label]')].some((one) => one.getClientRects().length > 0)
  if (!await page.evaluate(isLoading).catch(() => true)) return // caught: the page was loading itself again
  await page.waitForFunction(() => ![...document.querySelectorAll('[role="status"][aria-label]')].some((one) => one.getClientRects().length > 0), null, { timeout: 60_000 }).catch(() => console.log(`    still loading after a minute: ${page.url()}`))
  await page.waitForTimeout(seconds * 1000)
}

/** The full vault has the example tabs' own files too: each is tried in Settings, as a person would. */
async function tryExampleTabs(page, base) {
  for (;;) {
    await page.goto(`${base}/settings?tab=example_tabs`)
    const button = page.getByRole('button', { name: /^Try / }).first()
    if (!await button.waitFor({ timeout: 15_000 }).then(() => true, () => false)) return
    await button.click()
    await page.waitForURL(/\/tab\/example-/, { timeout: 60_000 }) // the app loads again, at the new tab
  }
}

async function shoot(opts) {
  const out = opts.out ?? join(tmpdir(), 'thinking-space-look', new Date().toISOString().replace(/[:.]/g, '-'))
  mkdirSync(out, { recursive: true })
  const { page, base, close, reportErrors } = await openSession(opts)
  try {
    if (opts.vault === 'full' && opts.samples) await tryExampleTabs(page, base)
    for (const route of opts.pages) {
      // `route@Label@Label…` opens the route, then takes each step in turn (steps.mjs).
      const { path, steps, name } = routeSteps(route)
      await page.goto(`${base}/${path}`)
      await settled(page, opts.wait)
      try {
        for (const step of steps) {
          await takeStep(page, step, { hold: holdHere, tap: (at, label) => holdHere(at, label, 60) })
          await settled(page, opts.wait)
        }
      } catch (error) {
        // Open folders are remembered from page to page, so clicking one twice closes it.
        console.log(`  ${name}: skipped, a step failed (${String(error.message).split('\n')[0]})`)
        process.exitCode = 1
        continue
      }
      if (opts.mac) {
        await page.evaluate((dark) => {
          document.documentElement.style.background = document.body.style.background = dark ? '#2b2b2d' : '#d9d9dc'
          document.querySelector('.ltm-app-shell')?.setAttribute('data-ltm-surface', 'electron')
        }, opts.dark || opts.theme === 'ink')
        await page.waitForTimeout(300)
      }
      await page.screenshot({ path: join(out, `${name}.png`), animations: opts.motion ? 'allow' : 'disabled', caret: 'hide' })
      console.log(`  ${name}.png`)
      if (opts.audit) {
        const text = opts.text ? await page.evaluate(auditText) : {} // before the other, which scrolls
        for (const [kind, lines] of Object.entries({ ...text, ...await touchAudit(page) })) if (lines.length) console.log(`    ${kind} (${lines.length}):\n      ${lines.slice(0, 25).join('\n      ')}`)
      }
      if (opts.names) {
        writeFileSync(join(out, `${name}.names.txt`), await page.locator('body').ariaSnapshot())
        for (const [kind, lines] of Object.entries(await page.evaluate(auditNames))) if (lines.length) console.log(`    ${kind} (${lines.length}):\n      ${lines.slice(0, 25).join('\n      ')}`)
      }
      if (opts.keys) {
        const { faint } = await touchAudit(page)
        const { stops, ...found } = { ...await keyAudit(page), faint }
        console.log(`    Tab stops: ${stops}`)
        for (const [kind, lines] of Object.entries(found)) if (lines.length) console.log(`    ${kind} (${lines.length}):\n      ${lines.slice(0, 25).join('\n      ')}`)
      }
    }
    console.log(`screenshots: ${out}`)
    reportErrors()
  } finally {
    await close()
  }
}

const FAINT = 16

async function compare(dirA, dirB) {
  const names = readdirSync(dirA).filter((n) => n.endsWith('.png') && !n.endsWith('.diff.png') && existsSync(join(dirB, n)))
  if (names.length === 0) throw new Error('No screenshots with the same name in both folders.')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  let changed = 0
  try {
    const page = await browser.newPage()
    for (const name of names) {
      const a = `data:image/png;base64,${readFileSync(join(dirA, name)).toString('base64')}`
      const b = `data:image/png;base64,${readFileSync(join(dirB, name)).toString('base64')}`
      const result = await page.evaluate(async ({ a, b }) => {
        const load = (src) => new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = src })
        const [ia, ib] = await Promise.all([load(a), load(b)])
        const w = Math.max(ia.width, ib.width), h = Math.max(ia.height, ib.height)
        const pixels = (img) => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h).data }
        const pa = pixels(ia), pb = pixels(ib)
        const diff = new OffscreenCanvas(w, h), dx = diff.getContext('2d'), out = dx.createImageData(w, h)
        let differ = 0
        let worst = 0
        for (let i = 0; i < pa.length; i += 4) {
          const d = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])
          const grey = (pa[i] + pa[i + 1] + pa[i + 2]) / 3
          const most = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]))
          if (most > worst) worst = most
          if (d > 24) { differ++; out.data.set([255, 0, 0, 255], i) } else out.data.set([grey, grey, grey, 70], i)
        }
        dx.putImageData(out, 0, 0)
        const blob = await diff.convertToBlob({ type: 'image/png' })
        const bytes = new Uint8Array(await blob.arrayBuffer())
        let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        return { share: differ / (w * h), worst, sameSize: ia.width === ib.width && ia.height === ib.height, png: btoa(bin) }
      }, { a, b })
      const pct = (result.share * 100).toFixed(3)
      // Text and image edges re-rasterise a shade differently now and then (at most a few
      // levels of 255); a real change to a screen moves pixels much further than FAINT.
      const faint = result.sameSize && result.worst <= FAINT
      if (faint && result.share > 0) {
        console.log(`  ${name}: identical (rendering noise: ${pct}% of pixels, at most ${result.worst}/255)`)
      } else if (result.share > 0 || !result.sameSize) {
        changed++
        const diffPath = join(dirB, name.replace(/\.png$/, '.diff.png'))
        writeFileSync(diffPath, Buffer.from(result.png, 'base64'))
        console.log(`  ${name}: ${pct}% of pixels differ${result.sameSize ? '' : ' (sizes differ)'} -> ${diffPath}`)
      } else {
        console.log(`  ${name}: identical`)
      }
    }
  } finally {
    await browser.close()
  }
  console.log(changed ? `${changed} of ${names.length} differ` : `all ${names.length} identical`)
  return changed
}

const argv = process.argv.slice(2)
try {
  if (argv[0] === 'compare') process.exitCode = (await compare(resolve(argv[1]), resolve(argv[2]))) ? 1 : 0
  else if (argv[0] === 'sheet') await sheet(resolve(argv[1]))
  else if (argv[0] === 'soak') await soak(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'swap') await checkSwap(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'switch') await benchSwitches(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'search') await benchSearch(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'walk') await walkTyping(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'still') await checkStill(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'caret-place') await checkCaretPlaces(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'caret') await checkCaret(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'typing') await benchTyping(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'activity') await benchAiActivity(parseArgs(argv.slice(1)), { openSession })
  else if (argv[0] === 'explorer') await benchExplorer(parseArgs(argv.slice(1)), { openSession })
  else await shoot(parseArgs(argv))
} catch (error) {
  console.error(String(error?.message ?? error))
  process.exitCode = 2
}
