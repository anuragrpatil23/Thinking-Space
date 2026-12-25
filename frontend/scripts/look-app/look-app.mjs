#!/usr/bin/env node
// The real desktop app, unseen: its main process, preload and built pages in a hidden copy with a
// made-up home and vault. For what the web app cannot show: main, preload, windows, web views,
// printing, files on disk, quitting. (docs/workflows/verify-a-change.md)
//
//   npm run look:app                     build, then every check, then each place against its memory limit
//   npm run look:app -- --pages kept     use the pages built last time (only main or preload changed)
//   npm run look:app -- note quit        only these checks
//   npm run look:app -- --out DIR        where the pictures go
//   npm run look:app -- tab/<id>@Label   pictures of these pages instead (pages.mjs); --dark, --width PIXELS, --add-files FILE.json
//   npm run look:app -- --packed X.app   a built app instead of the source, an Intel one too (docs/workflows/make-a-release.md)
//   npm run look:app -- weigh            the app as a weak computer has it: start, typing, memory, idle (weigh.mjs)
//
// Nothing real is touched: sandbox.mjs is the walls, entry.cjs what stands in for the system. The
// walls are tried before every start; one that is open means the app is not started.
/* global window, document, getComputedStyle, location, localStorage, indexedDB -- used inside evaluate, which runs in the page or in main */
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { madeUpEpub, madeUpPdf } from './madeUpBooks.mjs'
import { buildApp, makeRoom, patience, usePacked } from './copy.mjs'
import { pictureOf, shootPages } from './pages.mjs'
import { addedFiles } from '../look/steps.mjs'
import { weigh } from './weigh.mjs'

const args = process.argv.slice(2)
const option = (name) => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1] }
const keepPages = option('--pages') === 'kept'
const out = resolve(option('--out') ?? join(tmpdir(), 'thinking-space-look-app'))
const builtApp = option('--packed')
if (builtApp) usePacked(resolve(builtApp))
const slower = patience()
const LIMIT_MS = 150_000 * slower
if (args[0] === 'weigh') {
  const number = (name) => { const text = option(name); return text === null ? undefined : Number(text) }
  const asked = { throttle: number('--throttle'), disk: number('--disk'), program: number('--program'), rounds: number('--rounds'), places: option('--places')?.split(','), idleSeconds: number('--idle'), sessions: number('--sessions'), outFile: option('--out-file') ?? undefined, vault: option('--vault') ?? undefined }
  const anewAt = args.indexOf('--anew')
  if (anewAt > 0) { args.splice(anewAt, 1); asked.anew = true }
  const at = args.indexOf('--profile')
  if (at > 0) { args.splice(at, 1); asked.profile = true }
  asked.parts = args.slice(1)
  buildApp({ keepPages })
  try { await weigh(asked) } catch (error) { console.log(asked.parts.includes('places') ? `\n${error.message}` : error); process.exit(1) }
  process.exit(0)
}
const dark = args.includes('--dark')
if (dark) args.splice(args.indexOf('--dark'), 1)
const added = option('--add-files')
const wait = option('--wait')
const width = option('--width')
// A page has an address or steps; a check is one word.
const pages = args.filter((each) => /[/@]/.test(each))
const only = args.filter((each) => !pages.includes(each))
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const fail = (message) => { throw new Error(message) }
async function until(what, look, ms = 8000) {
  const end = Date.now() + ms * slower
  for (;;) {
    const seen = await look()
    if (seen) return seen
    if (Date.now() > end) fail(`${what}: not within ${ms / 1000} s`)
    await sleep(100)
  }
}

const DRAWING = '<!doctype html><title>Drawing</title><canvas id="c" width="200" height="100"></canvas><p id="p">waiting</p><script>c.getContext("2d").fillRect(9,9,60,60);p.textContent="drawn by its script"</script>'
const server = createServer((_request, response) => { response.setHeader('content-type', 'text/html'); response.end('<!doctype html><title>Another site</title><p>words of another site</p>') })
const siteUrl = await new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://localhost:${server.address().port}/`)))
const files = [
  { path: 'Files/drawing.html', text: DRAWING },
  { path: '.thinking-space/preferences/web-sites.json', text: JSON.stringify({ groups: [], bookmarks: [{ id: 'ws-look', name: 'Another site', url: siteUrl, partition: 'persist:ws-look', groupId: null }] }) },
  { path: '.thinking-space/home-canvas.json', text: JSON.stringify({ version: 1, tiles: [{ id: 'tile-look', type: 'web-widget', x: 1350, y: 1000, w: 380, h: 300, locked: false, siteId: 'ws-look', region: { x: 0, y: 0, w: 400, h: 300 }, pageWidth: 1000 }] }) },
]

let room = null
let live = null
const end = () => { room?.end(); server.close() }
let alarm = null
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { end(); process.exit(1) })

async function open() {
  const { app, log } = await room.open()
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000 * slower)
  // The side rail is there once the app has its folder; before that it may ask for one.
  await page.locator('a[href*="/settings"]').first().waitFor()
  live = { app, page, log }
  return live
}
/** As a person quits: the app's own quit, and it must be gone by itself. */
async function quit() {
  const { app, log } = live
  const gone = new Promise((done) => app.process().once('exit', done))
  await app.evaluate(({ app: main }) => {
    main.on('will-quit', () => process.stderr.write('look-app: quitting\n'))
    setTimeout(() => main.quit(), 0)
  })
  // Main holds a quit open for 0.4 s at most, for unsaved words. What comes after is Electron
  // waiting for this script's debugger to let go, which no person ever meets: not the app's time.
  await until('the app quitting', () => log.join('').includes('look-app: quitting'), 2000)
  await Promise.race([gone, sleep(1500 * slower)])
  room.killAll()
  live = null
}
const go = (page, hash) => page.evaluate((to) => { location.hash = to }, hash)
const fileRoute = (path) => `/thinking-space?file=${encodeURIComponent(path)}`
const words = (page, text) => page.waitForFunction((look) => document.body.innerText.includes(look), text)
const guests = (app) => app.evaluate(async ({ webContents }) => Promise.all(webContents.getAllWebContents().filter((each) => each.getType() === 'webview')
  .map(async (each) => ({ url: each.getURL(), text: await each.executeJavaScript('document.body.innerText').catch(() => '') }))))
async function picture(name) {
  writeFileSync(join(out, `${name}.png`), await pictureOf(live.app, live.page))
}
async function typeIn(page, path, text) {
  await go(page, fileRoute(path))
  await page.getByRole('button', { name: 'Edit file' }).first().click()
  const editor = page.locator('.cm-content').first()
  await editor.click()
  await page.keyboard.press('Meta+ArrowDown')
  await page.keyboard.type(text)
}

const checks = {
  async opens() {
    const { page } = live
    await go(page, '/thinking-space')
    await words(page, 'Garden plan')
    await words(page, 'Projects')
    await picture('opens')
  },
  async note() {
    await typeIn(live.page, 'Garden plan.md', ' Saved in the hidden copy.')
    await live.page.keyboard.press('Meta+s')
    const file = join(room.vault, 'Garden plan.md')
    await until('the words in the file', () => readFileSync(file, 'utf8').includes('Saved in the hidden copy.'))
    if (!readFileSync(file, 'utf8').includes('Rows of beans')) fail('the rest of the note is gone')
    // A second tab, in front as the app quits: it opens on that one, and the first is still what it was.
    const tabs = () => live.page.locator('.ltm-tab-item button[title]').allInnerTexts()
    const before = (await tabs()).length
    await live.page.getByRole('button', { name: 'Create new app tab' }).first().click()
    await until('a second tab', async () => (await tabs()).length === before + 1)
    await go(live.page, fileRoute('Every shape.md'))
    await words(live.page, 'Every shape')
    const left = await until('the name on the second tab', async () => { const all = await tabs(); return all.join().includes('Every shape') && all.join().includes('Garden plan') && all })
    await sleep(500)
    await quit()
    const { page } = await open()
    await until(`the note in front as it was left (${left.join(' | ')})`, () => page.evaluate(() => decodeURIComponent(location.hash).includes('Every shape.md')))
    await until(`the tabs as they were left (${left.join(' | ')})`, async () => (await tabs()).join() === left.join())
    await page.locator('.ltm-tab-item button[title]').filter({ hasText: 'Garden plan' }).first().click()
    await words(page, 'Saved in the hidden copy.')
    await picture('note')
  },
  async window() {
    const { app, page } = live
    const next = app.waitForEvent('window')
    await page.evaluate((route) => window.electronAPI.newWindow(route), '/thinking-space')
    const second = await next
    await words(second, 'Garden plan')
    await second.close()
    // The app started a second time brings forward its own window, never a hidden helper, whichever the system names first.
    const shown = await app.evaluate(({ app: main, BrowserWindow }) => {
      const helper = new BrowserWindow({ show: false })
      const all = BrowserWindow.getAllWindows
      const windows = [helper, ...all().filter((each) => each !== helper)]
      const seen = []
      for (const each of windows) { each.isVisible = () => false; each.show = () => seen.push(each === helper ? 'a helper' : 'the app') }
      BrowserWindow.getAllWindows = () => windows
      try { main.emit('second-instance'); return seen.join() } finally {
        BrowserWindow.getAllWindows = all
        for (const each of windows) { delete each.isVisible; delete each.show }
        helper.destroy()
      }
    })
    if (shown !== 'the app') fail(`a second start showed ${shown || 'nothing'}`)
  },
  async web() {
    const { app, page } = live
    await go(page, '/')
    await until('the web card', async () => (await guests(app)).some((guest) => guest.text.includes('words of another site')), 12_000)
    await picture('web-card')
    await go(page, fileRoute('Files/drawing.html'))
    await until('the drawing', async () => (await guests(app)).some((guest) => guest.text.includes('drawn by its script')))
    await picture('drawing')
  },
  async refuses() {
    const { app, page } = live
    const open = []
    const outside = await page.evaluate(async (vault) => window.electronAPI.read(vault, '../home/secret').then(() => 'read', (error) => String(error)), room.vault)
    if (outside === 'read' || /ENOENT/.test(outside)) open.push(`a path outside the vault was not refused (${outside})`)
    // The app's window sent to another site stays where it is.
    await page.evaluate((url) => { location.href = url }, siteUrl).catch(() => undefined)
    await sleep(500)
    const at = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getURL())
    if (!at.startsWith('ltm-app://-/')) open.push('the app’s window can be sent to another site')
    // Another site in a window that carries the bridge gets nothing through it.
    const answer = await app.evaluate(async ({ app: main, BrowserWindow }, { url, vault }) => {
      const stranger = new BrowserWindow({ show: false, webPreferences: { preload: `${main.getAppPath()}/build/src/preload.js`, contextIsolation: true, nodeIntegration: false, sandbox: true } })
      try {
        await stranger.loadURL(url)
        return await stranger.webContents.executeJavaScript(`window.electronAPI ? window.electronAPI.read(${JSON.stringify(vault)}, 'Garden plan.md').then(() => 'read', (e) => String(e)) : 'no bridge'`)
      } finally { stranger.destroy() }
    }, { url: siteUrl, vault: room.vault })
    if (answer === 'read') open.push('a page that is not the app’s can read a note through the bridge')
    if (open.length) {
      // The window may be on the other site now: the next check needs a fresh app.
      fail(open.join('; '))
    }
  },
  /** What an engine is handed (engineVaultFileBlock.ts), in the real main process: which vault is open is told by real windows. */
  async engine() {
    writeFileSync(join(room.vault, 'Engine plan.txt'), 'old')
    const seen = await live.app.evaluate(async ({ app: main, BrowserWindow, session }) => {
      const load = process.mainModule.require
      const blocks = `${main.getAppPath()}/build/src/lego_blocks`
      const { engineVaultFileBlock: file } = load(`${blocks}/engineVaultFileBlock.js`)
      const { createProfileBlock, deleteProfileBlock, getProfileAppPartitionBlock } = load(`${blocks}/profileRegistryBlock.js`)
      const said = async (work) => { try { return await work() } catch (error) { return String(error.message) } }
      const read = () => said(async () => Buffer.from(await file('Engine plan.txt').read()).toString())
      const { copy } = await file('Engine plan.txt').write(Buffer.from('new'), { keepCopy: true })
      const seen = { copy, one: await read(), outside: await said(() => file('../home/secret').read()) }
      const second = createProfileBlock({ name: 'Second', vaultRoot: `${main.getPath('userData')}/second` })
      const window = new BrowserWindow({ show: false, webPreferences: { session: session.fromPartition(getProfileAppPartitionBlock(second.id)) } })
      seen.two = await read()
      window.destroy()
      deleteProfileBlock(second.id)
      return { ...seen, after: await read() }
    })
    if (seen.one !== 'new' || seen.after !== 'new' || readFileSync(join(room.vault, 'Engine plan.txt'), 'utf8') !== 'new') fail(`the file was not written and read (${JSON.stringify(seen)})`)
    if (readFileSync(join(room.vault, seen.copy), 'utf8') !== 'old') fail('the old file was not kept')
    if (!seen.outside.includes('without ".."')) fail(`a path outside the vault was not refused (${seen.outside})`)
    if (!seen.two.includes('more than one profile')) fail(`with two profiles open the vault was guessed (${seen.two})`)
  },
  async pdf() {
    const made = await live.page.evaluate(() => window.electronAPI.exportedPagePdf('<!doctype html><h1>A page to print</h1><p>Some words.</p>'))
    const bytes = Buffer.from(made.bytesBase64, 'base64')
    if (bytes.subarray(0, 5).toString() !== '%PDF-' || bytes.length < 2000) fail(`no PDF came back (${bytes.length} bytes)`)
    writeFileSync(join(out, 'export.pdf'), bytes)
  },
  /** A PDF, a large one and a book that something else writes again while they are open: the new one, at the same place. */
  async replaced() {
    const { page } = live
    const place = (key, path) => page.evaluate(([key, path]) => JSON.parse(localStorage.getItem(key) ?? '{}')[path], [key, path])
    for (const [name, padding] of [['Small', 0], ['Large', 26_000_000]]) {
      const path = `Files/${name}.pdf`
      writeFileSync(join(room.vault, path), madeUpPdf('one', 30, padding))
      await go(page, fileRoute(path))
      const pane = page.locator('[data-page="1"]:visible').first()
      await pane.locator('canvas').waitFor()
      await pane.hover()
      await page.mouse.wheel(0, 9000)
      const before = await until('the place in the PDF', () => place('thinkspc:pdf-reading-positions', path))
      if (before.page < 5) fail(`the PDF was not scrolled (page ${before.page})`)
      const shown = page.locator(`[data-page="${before.page}"]:visible`)
      await shown.locator('.textLayer').getByText(`Edition one page ${before.page}`, { exact: true }).waitFor({ state: 'attached' })
      await picture(`replaced-${name}-1`)
      await shown.locator('canvas').evaluate((canvas) => { canvas.dataset.kept = 'yes' })
      utimesSync(join(room.vault, path), new Date(), new Date())
      await sleep(1500)
      if (!(await shown.locator('canvas[data-kept]').count())) fail(`${path} was opened again though it was only touched`)
      writeFileSync(join(room.vault, path), madeUpPdf('two, later', 30, padding))
      await shown.locator('.textLayer').getByText(`Edition two, later page ${before.page}`, { exact: true }).waitFor({ state: 'attached' })
      await sleep(600)
      const off = await shown.evaluate((el) => { let up = el.parentElement; while (!/auto|scroll/.test(getComputedStyle(up).overflowY)) up = up.parentElement; const [a, b] = [el.getBoundingClientRect(), up.getBoundingClientRect()]; return (b.top + (parseFloat(getComputedStyle(up).scrollPaddingTop) || 0) - a.top) / a.height })
      await picture(`replaced-${name}-2`)
      if (Math.abs(off - before.offset) > 0.02) fail(`${path} came back at ${off.toFixed(3)} of page ${before.page}, and was left at ${before.offset}`)
    }
    const path = 'Files/Made up.epub'
    writeFileSync(join(room.vault, path), await madeUpEpub('one', 12))
    await go(page, fileRoute(path))
    // Its chapters only: an empty frame of the page has nothing that answers
    const chapters = () => page.frames().filter((frame) => frame.url().startsWith('blob:'))
    const inBook = (words) => until(`"${words}" in the book`, async () => {
      for (const frame of chapters()) if ((await frame.evaluate(() => document.body?.innerText ?? '').catch(() => '')).includes(words)) return true
      return false
    })
    await inBook('Edition one chapter 1')
    for (let turn = 0; turn < 4; turn += 1) { await page.keyboard.press('ArrowRight'); await sleep(900) }
    const before = await until('the place in the book', () => place('thinkspc:epub-reading-positions', path))
    let chapter = 0
    for (const frame of chapters()) chapter = Number((await frame.evaluate(() => document.body?.innerText ?? '').catch(() => '')).match(/Edition one chapter (\d+)/)?.[1] ?? chapter)
    await picture('replaced-book-1')
    writeFileSync(join(room.vault, path), await madeUpEpub('two, later', 12))
    await inBook(`Edition two, later chapter ${chapter}`)
    await sleep(600)
    await picture('replaced-book-2')
    if (chapter < 2) fail(`the book was not turned (${before.fraction})`)
  },
  /** The one reading of all notes (readNotesOnceOrch.ts): begins after the first sync, goes on after a quit, ends, and never begins again. */
  async once() {
    const readTo = () => live.page.evaluate(() => localStorage.getItem('thinkingspace:notesReadOnce3'))
    const isDone = async () => (await readTo()) === 'done'
    /** The paths that have a row, after taking away the rows of `drop` ('all' of them, or one path). */
    const rows = (drop = null) => live.page.evaluate((drop) => new Promise((done, fail) => {
      const ask = indexedDB.open('ThinkingSpaceDB')
      ask.onerror = () => fail(ask.error)
      ask.onsuccess = () => {
        const paths = []
        const change = ask.result.transaction('nodes', 'readwrite')
        change.objectStore('nodes').openCursor().onsuccess = ({ target: { result: at } }) => {
          if (!at) return
          if (drop === 'all' || at.value.filePath === drop) at.delete()
          else paths.push(at.value.filePath)
          at.continue()
        }
        change.oncomplete = () => { ask.result.close(); done(paths.sort()) }
      }
    }), drop)
    const restart = async () => { await live.page.reload(); await live.page.locator('a[href*="/settings"]').first().waitFor() }

    await until('the first sync', isDone) // a full sync counts as the reading
    const all = await rows()
    if (all.length < 40) fail(`only ${all.length} notes have a row`)
    // As an older version left it: the files are known, the rows are not.
    await rows('all')
    await live.page.evaluate(() => { localStorage.removeItem('thinkingspace:notesReadOnce3'); localStorage.setItem('thinkingspace:notesReadOncePace', '{"startAfterMs":300,"restMs":500}') })
    await restart()
    await until('the reading begun', readTo)
    await quit()
    await open()
    const stoppedAt = await readTo()
    if (!stoppedAt || stoppedAt === 'done') fail(`it was not stopped in the middle but at ${stoppedAt}`)
    const readBefore = (await rows())[0]
    await rows(readBefore) // comes back only if the reading begins from the start
    await until('the reading ended', isDone, 12_000)
    const missing = all.filter((path) => path !== readBefore)
    const now = await rows(all.at(-1))
    if (missing.slice(0, -1).some((path) => !now.includes(path))) fail(`${missing.length - now.length} notes got no row`)
    if (now.includes(readBefore)) fail('it began from the start after the quit')
    await restart()
    await sleep(1500)
    if ((await rows()).includes(all.at(-1)) || !(await isDone())) fail('it began again after it had ended')
    console.log(`      stopped after ${stoppedAt}; ${all.length} notes`)
  },
  async settings() {
    await go(live.page, '/settings')
    await words(live.page, 'Appearance')
    await words(live.page, 'Folder and sync')
    await picture('settings')
  },
  /** The menu bar presses the page's own keys (appMenusBlock.ts). A click here is a click on the item. */
  async menus() {
    const { app, page } = live
    const choose = (menu, item) => app.evaluate(({ Menu, BrowserWindow }, [menu, item]) => {
      const found = Menu.getApplicationMenu().items.find(({ label }) => label === menu)?.submenu.items.find(({ label }) => label === item)
      if (!found) throw new Error(`no ${menu} > ${item}`)
      found.click(undefined, BrowserWindow.getAllWindows()[0], undefined)
    }, [menu, item])
    const at = (route) => page.waitForFunction((to) => location.hash.startsWith(`#${to}`), route).catch(async () => fail(`not at ${route} but at ${await page.evaluate(() => location.hash)}`))
    const tabs = () => page.locator('[aria-label^="Close tab"], [aria-label^="Close "][aria-label$=" tab"]').count()
    const appName = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].label)
    await go(page, '/thinking-space'); await words(page, 'Garden plan')
    await choose(appName, 'Settings…'); await at('/settings')
    await choose('File', 'New Note'); await at('/new-thought')
    await choose('Go', 'Graph'); await at('/vault-graph') // not Reading: some copies send its address on to another
    await choose('Go', 'Back'); await at('/new-thought')
    await choose('Go', 'Quick Search…'); await page.getByRole('dialog').first().waitFor()
    await page.keyboard.press('Escape'); await page.getByRole('dialog').first().waitFor({ state: 'hidden' })
    await choose('File', 'New Tab'); await until('a second tab', async () => (await tabs()) >= 2)
    const many = await tabs()
    await choose('File', 'Close Tab'); await until('one tab fewer', async () => (await tabs()) < many)
    await choose('File', 'Close Tab'); await sleep(400)
    if (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length) < 1) fail('Close Tab closed the window')
    // A window of another site has no answer to the key, so the key closes the window, as everywhere on the Mac.
    const left = await app.evaluate(async ({ Menu, BrowserWindow }, url) => {
      const other = new BrowserWindow({ show: false })
      await other.loadURL(url)
      Menu.getApplicationMenu().items.find(({ label }) => label === 'File').submenu.items.find(({ label }) => label === 'Close Tab').click(undefined, other, undefined)
      await new Promise((done) => setTimeout(done, 500))
      const isGone = other.isDestroyed()
      if (!isGone) other.destroy()
      return isGone ? '' : 'it stayed'
    }, siteUrl)
    if (left) fail(`Close Tab on another site’s window: ${left}`)
    console.log(await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map((menu) => `      ${menu.label}: ${menu.submenu.items.filter(({ type }) => type !== 'separator').map(({ label, accelerator }) => label + (accelerator ? ` (${accelerator})` : '')).join(', ')}`).join('\n')))
  },
  /** The zoom row of the ⋯ menu: the app's own zoom, the View menu's value, in every window and after a restart. */
  async zoom() {
    let { app, page } = live
    const level = (at = 0) => app.evaluate(({ BrowserWindow }, at) => BrowserWindow.getAllWindows()[at].webContents.getZoomLevel(), at)
    const view = (item) => app.evaluate(({ Menu, BrowserWindow }, item) => {
      const window = BrowserWindow.getAllWindows()[0]
      Menu.getApplicationMenu().items.find(({ label }) => label === 'View').submenu.items.find(({ label }) => label === item).click(undefined, window, window.webContents)
    }, item)
    const row = (on) => on.getByRole('group', { name: 'Zoom', exact: true })
    const says = async (words, on = page) => {
      let now = ''
      await until(`the row saying ${words}`, async () => { now = (await row(on).innerText()).replace(/\s/g, ''); return now.includes(words) })
        .catch(async (error) => fail(`${error.message}: it says ${now}${on === page ? '' : ' in the second window'}, kept is ${await on.evaluate(() => localStorage.getItem('ltm-app-zoom'))}`))
    }
    const openMenu = async (on = page) => { await on.getByRole('button', { name: 'Menu', exact: true }).click(); await row(on).waitFor() }
    /** How far the menu's right edge and top are from the button it hangs from, in the page's own pixels. */
    const hangs = () => page.evaluate(() => {
      const [menu, button] = [document.querySelector('[role="menu"]'), document.querySelector('button[aria-label="Menu"]')].map((el) => el.getBoundingClientRect())
      return { under: menu.top - button.bottom, right: Math.min(menu.right, window.innerWidth) - button.right, inside: menu.right <= window.innerWidth && menu.bottom <= window.innerHeight }
    })
    await go(page, '/thinking-space'); await words(page, 'Garden plan')
    await openMenu(); await says('100%')
    const before = await hangs()
    for (const [name, words, want] of [['more', '110%', 0.5], ['more', '120%', 1], ['more', '131%', 1.5]]) {
      await page.getByRole('menuitem', { name: `Zoom: ${name}` }).click()
      await says(words)
      if (Math.abs(await level() - want) > 0.01) fail(`the row says ${words} and the window is at ${await level()}`)
      let now
      await until(`the menu under its button at ${words}`, async () => { now = await hangs(); return now.inside && Math.abs(now.under - before.under) <= 2 && Math.abs(now.right - before.right) <= 2 }, 2000)
        .catch((error) => fail(`${error.message}: ${JSON.stringify({ before, now })}`))
    }
    await picture('zoom-131')
    // The menu bar and the row are one value, also while the row is open
    await view('Zoom In'); await says('144%')
    await view('Zoom Out'); await view('Zoom Out'); await says('120%')
    await page.getByRole('menuitem', { name: /back to the usual/ }).click(); await says('100%')
    await page.getByRole('menuitem', { name: 'Zoom: less' }).click(); await says('91%')
    // Whatever a page asks for, it stays within the limits
    for (const asked of ['99', 'NaN', '"4"', '-Infinity']) await page.evaluate((text) => window.electronAPI.appZoomSet(text === 'NaN' ? NaN : text === '-Infinity' ? -Infinity : JSON.parse(text)), asked)
    if (await level() !== 4) fail(`asked for 99, the window is at ${await level()}`)
    await view('Actual Size'); await page.getByRole('menuitem', { name: 'Zoom: more' }).click(); await says('110%')
    const next = app.waitForEvent('window')
    await page.evaluate((route) => window.electronAPI.newWindow(route), '/thinking-space')
    const second = await next
    await words(second, 'Garden plan')
    await openMenu(second)
    await says('110%', second)
    // Zoomed in one window, the other goes along, whoever did it
    await view('Zoom In'); await says('120%'); await says('120%', second)
    await second.getByRole('menuitem', { name: 'Zoom: less' }).click(); await says('110%', second); await says('110%')
    await second.close()
    await page.keyboard.press('Escape')
    await sleep(1000)
    await quit();
    ({ app, page } = await open())
    // Remembered, and there before the first thing is drawn
    if (Math.abs(await level() - 0.5) > 0.01) fail(`left at 110%, the app came back at level ${await level()}`)
    await openMenu(); await says('110%', page)
    // A page that starts anew: every width it had from its first picture on
    await page.addInitScript(() => { window.widths = []; const look = () => { if (document.getElementById('root')?.childElementCount) window.widths.push(window.innerWidth); if (window.widths.length < 60) window.requestAnimationFrame(look) }; window.requestAnimationFrame(look) })
    await page.reload(); await words(page, 'Garden plan')
    await until('sixty frames', () => page.evaluate(() => window.widths.length >= 60))
    const widths = [...new Set(await page.evaluate(() => window.widths))]
    if (widths.length !== 1) fail(`the page jumped as it opened: ${widths.join(', ')} px wide`)
    await openMenu()
    await view('Actual Size'); await says('100%'); await page.keyboard.press('Escape')
  },
  /** Settings > Appearance > Pinch to magnify. The pinch is Chromium's own made gesture: `sendInputEvent` makes none. */
  async magnify() {
    const { page } = live
    const cdp = await page.context().newCDPSession(page)
    const view = () => page.evaluate(() => { const { scale, offsetLeft, offsetTop } = window.visualViewport; return { scale, offsetLeft, offsetTop, main: Math.round(document.querySelector('main').getBoundingClientRect().height) } })
    const pinch = async (scaleFactor) => { await cdp.send('Input.synthesizePinchGesture', { x: 700, y: 400, scaleFactor, relativeSpeed: 800, gestureSourceType: 'mouse' }); await sleep(300); return view() }
    const near = (scale, want) => Math.abs(scale - want) < 0.05
    const turn = async (on) => {
      await go(page, '/settings?tab=appearance')
      const knob = page.getByRole('switch', { name: 'Pinch to magnify' })
      await knob.waitFor()
      if ((await knob.getAttribute('aria-checked') === 'true') !== on) await knob.click()
    }
    const note = async (name = 'Garden plan') => { await go(page, fileRoute(`${name}.md`)); await words(page, name) }

    await note()
    const flat = await view()
    if ((await pinch(1.6)).scale !== 1) fail('it magnifies before anyone turned it on')
    await turn(true)
    await picture('magnify-switch')
    await note()
    const big = await pinch(1.6)
    if (!near(big.scale, 1.6)) fail(`a pinch by 1.6 left the window at ${big.scale}`)
    if (big.main !== flat.main) fail(`the page was laid out anew: ${flat.main} px high, then ${big.main}`)
    await picture('magnify-note')
    // It slides to every edge
    for (const [xDistance, yDistance, side, far] of [[-3000, 0, 'offsetLeft', true], [3000, 0, 'offsetLeft', false], [0, -6000, 'offsetTop', true], [0, 6000, 'offsetTop', false]]) {
      await cdp.send('Input.synthesizeScrollGesture', { x: 700, y: 400, xDistance, yDistance, speed: 6000, gestureSourceType: 'mouse' })
      await sleep(300)
      const at = (await view())[side]
      if (far ? at < 100 : at > 1) fail(`sliding ${JSON.stringify({ xDistance, yDistance })} left ${side} at ${at}`)
    }
    await turn(true)
    if ((await view()).scale !== 1) fail('another page opened magnified')
    if (!near((await pinch(1.6)).scale, 1.6)) fail('it does not magnify after a change of page')
    await page.getByRole('switch', { name: 'Pinch to magnify' }).press('Space')
    await until('normal size once it is off', async () => (await view()).scale === 1, 2000)
    if ((await pinch(1.6)).scale !== 1) fail('it magnifies after it was turned off')
  },
  /** The error log and crash reports (docs/reference/blocks/problems.md), in the copy's own log folder. */
  async problems() {
    let { app, page } = live
    const folder = await app.evaluate(({ app: main }) => main.getPath('logs'))
    if (!folder.startsWith(join(room.home, 'Library', 'Logs'))) fail(`the log is not in the room but in ${folder}`)
    const names = () => readdirSync(folder)
    const errors = () => names().filter((name) => /^errors-.*\.txt$/.test(name)).map((name) => readFileSync(join(folder, name), 'utf8')).join('')
    const crashes = (kind) => names().filter((name) => name.endsWith(`-${kind}.txt`))
    const line = (words) => page.getByRole('status').filter({ hasText: words })
    const none = async (when) => { await sleep(1500); if (await line('unexpectedly').count()) fail(`the quiet line stands ${when}`) }

    // An error in the page, three times, with a key and a note's name in the address
    await go(page, fileRoute('Garden plan.md'))
    await page.evaluate(() => { for (const wait of [0, 300, 600]) setTimeout(() => { throw new Error('look-app broke on purpose, password=lovelace1815') }, wait) })
    await until('the error in the log', () => existsSync(folder) && /look-app broke on purpose.*\(3 times/.test(errors()), 12_000)
    const found = errors()
    if (found.includes('lovelace')) fail('a password stands in the log')
    if (found.includes('Garden')) fail('the note’s name from the address stands in the log')
    if (!/\/thinking-space {2}.*broke on purpose[^\n]*\n {4}at /.test(found)) fail(`the page or where it happened is not in the log: ${JSON.stringify(found.slice(0, 600))}`)
    for (const name of names()) if (statSync(join(folder, name)).mode & 0o077) fail(`others can read ${name}`)

    // A helper, then the page's own process
    await app.evaluate(({ app: main }) => { process.kill(main.getAppMetrics().find(({ type }) => type === 'Utility').pid, 'SIGKILL') })
    await until('the report of a helper', () => crashes('helper').length === 1)
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer() })
    await until('the report of the page', () => crashes('page').length === 1)
    await until('the page back by itself, with the quiet line', () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('document.body.innerText.includes("window stopped unexpectedly")')), 15_000)
    await picture('problems-window')

    // A normal quit is no crash, and what was said is not said again
    await quit(); ({ app, page } = await open())
    await none('after a normal quit')
    const called = [...crashes('app'), ...crashes('stopped')]
    if (called.length) fail(`a normal quit was called a crash: ${readFileSync(join(folder, called[0]), 'utf8').slice(0, 900)}`)

    // Main killed from outside: a report, but no crash. Files of last month go at the start.
    writeFileSync(join(folder, 'errors-2020-01-01.txt'), 'old')
    writeFileSync(join(folder, 'notes-2020-01-01.txt'), 'not ours')
    room.killAll(); live = null; ({ app, page } = await open())
    await none('after somebody killed the app')
    if (existsSync(join(folder, 'errors-2020-01-01.txt'))) fail('an old log was not cleared')
    if (!existsSync(join(folder, 'notes-2020-01-01.txt'))) fail('a file that is not the log’s was cleared')
    await quit()
    await until('the report of a run that was stopped', () => crashes('stopped').length === 1)

    // The same with a crash report by macOS, made up in its place: nothing may crash for real here
    await open()
    const run = JSON.parse(readFileSync(join(folder, 'last-run.json'), 'utf8'))
    const told = join(room.home, 'Library', 'Logs', 'DiagnosticReports')
    const time = (ms) => `${new Date(ms).toISOString().slice(0, 23).replace('T', ' ')} +0000`
    room.killAll(); live = null
    mkdirSync(told, { recursive: true })
    writeFileSync(join(told, 'Look.ips'), `{"bug_type":"309"}\n{ "captureTime" : "${time(Date.now())}", "pid" : ${run.pid}, "procLaunch" : "${time(run.startedAt)}", "exception" : {"type":"EXC_BAD_ACCESS","signal":"SIGSEGV"} }`)
    ;({ app, page } = await open())
    await line('closed unexpectedly').waitFor()
    if (crashes('app').length !== 1) fail('no report of the crash')
    await picture('problems-line')
    await page.getByRole('button', { name: 'Show report' }).click()
    await words(page, 'Problems')
    await page.getByRole('button', { name: /closed unexpectedly/ }).first().click()
    await page.getByRole('button', { name: 'Copy report' }).first().waitFor()
    await picture('problems-about')
    await app.evaluate(({ Menu }) => { Menu.getApplicationMenu().items.find(({ label }) => label === 'Tools').submenu.items.find(({ label }) => label.startsWith('Show Error Log')).click() })
    await until('the report in Finder', async () => (await app.evaluate(() => global.__lookApp.asked)).some((each) => each.startsWith('shell.showItemInFolder') && each.includes('-app.txt')), 3000)
    await page.reload()
    await page.locator('a[href*="/settings"]').first().waitFor()
    await none('a second time')
  },
  /** A question to Claude Code still open is ended with the app, and does not go on out of the person's plan. */
  async question() {
    const { app, page, log } = live
    await app.evaluate(() => { global.__lookApp.keepsAnswering = true })
    await page.evaluate(() => { void window.electronAPI.claudeCliChat('look', { userPrompt: 'Sum up the week', timeoutMs: 60_000 }) })
    await until('the question asked', async () => (await app.evaluate(() => global.__lookApp.asked)).some((each) => each.startsWith('ask Claude')))
    if (log.join('').includes('Claude ended')) fail('the question was ended before the quit')
    await quit()
    if (!log.join('').includes('look-app: Claude ended SIGTERM')) fail('the question goes on after the app is gone')
  },
  async quit() {
    const typed = 'Typed just before quitting.'
    await typeIn(live.page, 'Every shape.md', ` ${typed}`)
    await quit()
    const drafts = join(room.vault, '.thinking-space', 'drafts')
    const holds = (path) => readFileSync(path, 'utf8').includes(typed)
    const inNote = holds(join(room.vault, 'Every shape.md'))
    const inDraft = existsSync(drafts) && readdirSync(drafts).some((name) => holds(join(drafts, name)))
    const { page } = await open()
    if (inNote) return
    // The page for a new note offers the draft back, from the vault or from the page's own store.
    const offer = () => page.getByRole('button', { name: 'Restore' }).first()
    await go(page, '/new-thought')
    await offer().waitFor().catch(() => fail(`the words are gone${inDraft ? ' from the screen; a draft in the vault has them' : ': in no file, and not offered back'}`))
    await words(page, typed)
    await picture('quit-new-note')
    // So does the note itself. Nothing is written before the person says Restore.
    await go(page, fileRoute('Every shape.md'))
    await offer().waitFor().catch(() => fail('the note itself does not offer its words back'))
    if (!(await page.getByRole('region', { name: 'Unsaved notes' }).first().innerText()).includes(`“${typed}”`)) fail('the offer does not quote the unsaved words')
    await picture('quit-note')
    if (holds(join(room.vault, 'Every shape.md'))) fail('the words went into the note before anyone chose')
    await offer().click()
    await until('the restored words in the note', () => holds(join(room.vault, 'Every shape.md')))
    await go(page, '/new-thought')
    await offer().waitFor({ state: 'hidden' }).catch(() => fail('the restored words are still offered on the page for a new note'))
    // Both places are promised (docs/contracts/DURABILITY.md): the quit waits for the file.
    if (!inDraft) fail('the words are offered back, but the quit did not wait for the draft in the vault')
  },
}

const unknown = only.filter((name) => !checks[name])
if (unknown.length) { console.log(`No such check: ${unknown.join(', ')}. There are: ${Object.keys(checks).join(', ')}`); end(); process.exit(2) }
let failed = 0
let opened = true
try {
  mkdirSync(out, { recursive: true })
  buildApp({ keepPages })
  alarm = setTimeout(() => { console.log(`\nSTOPPED: longer than ${LIMIT_MS / 1000} s`); end(); process.exit(1) }, LIMIT_MS)
  room = makeRoom({ files: added ? [...files, ...addedFiles(resolve(added))] : files })
  if (pages.length) failed += await shootPages(await open(), pages, { out, dark, width: Number(width) || undefined, ...(wait ? { wait: Number(wait) } : {}) })
  for (const name of only.length || pages.length ? only : Object.keys(checks)) {
    const started = Date.now()
    try {
      if (!live) await open().catch((error) => { opened = false; throw error })
      await checks[name]()
      console.log(`ok    ${name.padEnd(9)} ${((Date.now() - started) / 1000).toFixed(1)} s`)
    } catch (error) {
      failed += 1
      console.log(`FAIL  ${name.padEnd(9)} ${String(error.message ?? error).split('\n')[0]}`)
      if (live) await Promise.race([picture(`${name}-failed`).catch(() => undefined), sleep(3000)])
      // The next check starts from a fresh app, whatever this one left behind.
      room.killAll()
      live = null
      if (!opened) { console.log('the app does not open: the other checks were not run'); break }
    }
  }
  if (live) {
    const asked = await live.app.evaluate(() => global.__lookApp.asked)
    console.log(`\nasked of the system and refused (${asked.length}):\n  ${[...new Set(asked)].slice(0, 12).join('\n  ')}`)
    await quit().catch((error) => { failed += 1; console.log(`FAIL  ${error.message}`) })
  }
  const { before, during } = room.front()
  const moved = during.filter((name) => name && name !== before)
  console.log(moved.length ? `the app in front changed while it ran: ${before} -> ${moved.join(', ')} (it may have been the person)` : `in front all along: ${before || 'unknown'}`)
  console.log(`pictures: ${out}`)
} catch (error) {
  failed += 1
  console.log(String(error.message ?? error))
} finally {
  clearTimeout(alarm)
  const left = room?.left() ?? []
  end()
  if (left.length) console.log(`ended ${left.length} processes that were still there`)
}
// Before a ship each place is also held to its memory limit (holdPlaces.mjs).
if (!only.length && !pages.length) try { await weigh({ parts: ['places'] }) } catch (error) { failed += 1; console.log(`FAIL  places\n${error.message}`) }
process.exit(failed ? 1 : 0)
