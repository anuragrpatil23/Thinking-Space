// The app as a weak computer has it: `npm run look:app -- weigh`. The real app, hidden, on 5,000
// made-up notes (fixtureVault.mjs, "lived"), with the page's processor slowed and the disk and the
// programs main starts as slow as an old machine's. It says how long the start takes, how typing and
// scrolling feel, what memory every process holds and what the app does when nobody touches it.
//
//   npm run look:app -- weigh [start | page | places | use | rest]... [--throttle 4] [--disk MS] [--program MS] [--rounds 4] [--places /,/settings] [--idle SECONDS] [--sessions N] [--vault real] [--out-file FILE] [--pages kept]
//
//   start  the first start ever and an everyday one   page  a slow processor: load, scroll, type
//   places what each place and each personal tab costs, against its limit: made on opening, kept, graphics, what moves (holdPlaces.mjs)
//   use    memory and processor time after use, in front and hidden (--profile says what is running)
//   rest   nobody touches it, on each of --places (Home and a note): in front, behind another window and hidden,
//          --idle SECONDS each (120). Processor time, memory, and by name which timers and frames ran,
//          what was asked of main, which files main touched and what went to the network. --sessions 14: as many
//          Claude Code sessions at work meanwhile, their made-up transcripts (24 MB each) growing every second
//
//   --vault real   on a vault and transcripts of the size a real one reached (realVault.mjs; 4 GB in .cache/look-app while kept):
//          `start` then also says each process's peak, and with --profile who asked for the memory.
//          It fails when the page held more than 700 MB. --anew: every transcript is parsed again, as after a new CACHE_VERSION (not held to it)
//
// The first run prepares a room (a minute and a half: the search index is written a minute after a
// start); later runs begin there. Parts can run side by side, but take times from a run alone. Compare the counts between runs (requests of main, reads, programs): times move on a busy machine.
/* global window, document, localStorage, location, performance, requestAnimationFrame, PerformanceObserver, Event -- used in the page */
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CACHE, FRONTEND, makeRoom } from './copy.mjs'
import { touchBusy, writeRealVault } from './realVault.mjs'
import { holdPlaces } from './holdPlaces.mjs'
import { memoryKinds, watchMaking, watchMemory } from './watchMemory.mjs'

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const run = (file, args) => { try { return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch (error) { return String(error.stdout ?? '') } }
/** Asked again when a busy main lost the answer ("Resulting promise was garbage collected"). */
async function askMain(app, question) {
  for (let turn = 0; ; turn++) try { return await app.evaluate(question) } catch (error) { if (turn === 5 || !/garbage collected/.test(String(error))) throw error; await sleep(400) }
}
const fileRoute = (path) => `/thinking-space?file=${encodeURIComponent(path)}`
const middle = (list, share) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? 0

/** Runs in the page before the app's own code: when things first came, and what blocked it. */
function watchPage() {
  if (window.top !== window) return
  const seen = window.__weigh = { at: {}, tasks: [], keys: [] }
  const look = () => {
    const now = performance.now()
    const has = { rail: 'a[href*="/settings"]', words: '.ltm-app-main h1, .ltm-app-main p, .ltm-app-main [data-canvas-tile]', editor: '.cm-content' }
    for (const [name, selector] of Object.entries(has)) if (!(name in seen.at) && document.querySelector(selector)) seen.at[name] = Math.round(now)
    if (Object.keys(seen.at).length < 3) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
  setTimeout(() => { for (const name of ['rail', 'words', 'editor']) seen.at[name] ??= -1 }, 30_000) // nothing of this tool runs on while the app rests
  new PerformanceObserver((list) => { for (const each of list.getEntries()) seen.tasks.push([each.startTime, each.duration]) }).observe({ type: 'longtask', buffered: true })
  new PerformanceObserver((list) => { for (const each of list.getEntries()) if (each.name === 'keydown') seen.keys.push(each.duration) }).observe({ type: 'event', durationThreshold: 16, buffered: true })
}

/** Runs in the page before the app's own code: every timer and frame that runs, by the place in the code that asked for it. */
function countPage() {
  if (window.top !== window) return
  const ran = window.__rest = {}
  const from = () => (new Error().stack ?? '').split('\n').slice(3).map((line) => line.trim().replace(/^at /, '').replace(/ltm-app:\/\/-\/(assets\/)?/, '')).filter((line) => !line.includes('<anonymous>')).slice(0, 3).join(' < ')
  const name = (kind) => { const key = `${kind} ${from()}`; return () => { ran[key] = (ran[key] ?? 0) + 1 } }
  for (const kind of ['setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback']) {
    const real = window[kind].bind(window)
    window[kind] = (job, ...rest) => { if (typeof job !== 'function') return real(job, ...rest); const count = name(kind); return real((...given) => { count(); return job(...given) }, ...rest) }
  }
}

/** As a page in a window behind another one: still seen, no longer the one in use. */
function leavePage() {
  document.hasFocus = () => false
  document.activeElement?.blur?.()
  window.dispatchEvent(new Event('blur'))
}

/** Memory (as Activity Monitor counts it, in MB) and processor seconds of each process of the copy. */
async function processes(app, room) {
  const kinds = new Map((await askMain(app, ({ app: main }) => main.getAppMetrics().map((each) => [each.pid, each.name ?? each.type]))))
  const out = {}
  for (const pid of room.pids()) {
    const kind = kinds.get(pid)
    if (!kind) continue
    const found = /phys_footprint: ([\d.]+) (KB|MB|GB)/.exec(run('/usr/bin/footprint', ['-p', String(pid)]))
      ?? /Footprint: ([\d.]+) (KB|MB|GB)/i.exec(run('/usr/bin/footprint', ['-p', String(pid)]))
    const time = run('/bin/ps', ['-o', 'time=', '-p', String(pid)]).trim().split(':').map(Number)
    const row = out[kind] ??= { mb: 0, cpu: 0 }
    row.mb += found ? Number(found[1]) * { KB: 1 / 1024, MB: 1, GB: 1024 }[found[2]] : 0
    row.cpu += time.reduce((sum, part) => sum * 60 + part, 0)
  }
  for (const row of Object.values(out)) row.mb = Math.round(row.mb)
  return out
}
const total = (held) => Object.values(held).reduce((sum, each) => sum + each.mb, 0)
const counted = (app) => askMain(app, () => JSON.parse(JSON.stringify(global.__lookApp.counts)))
const lessThan = (before, after) => Object.fromEntries(Object.entries(after).map(([name, n]) => [name, n - (before[name] ?? 0)]).filter(([, n]) => n))

async function idle(app, room, seconds) {
  const [before, asked] = [await processes(app, room), (await counted(app)).ipc]
  await sleep(seconds * 1000)
  const [after, askedAfter] = [await processes(app, room), (await counted(app)).ipc]
  const cpu = Object.fromEntries(Object.entries(after).map(([kind, row]) => [kind, Number((row.cpu - (before[kind]?.cpu ?? 0)).toFixed(2))]))
  return { seconds, cpu, asked: lessThan(asked, askedAfter) }
}

/** What the page's own scripts are busy with, by function. */
async function profiled(cdp, ms) {
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.start')
  await sleep(ms)
  const { profile } = await cdp.send('Profiler.stop')
  const own = new Map()
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]))
  profile.samples.forEach((id, i) => { const { functionName, url, lineNumber, columnNumber } = nodes.get(id).callFrame; const key = `${functionName || '(no name)'} ${url.split('/').pop()}:${lineNumber}:${columnNumber}`; own.set(key, (own.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000) })
  return [...own].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([key, time]) => `${time.toFixed(0)} ms ${key}`)
}

/** As a page in a hidden window: told so, and given no frames. (The copy's window is never shown, so hiding it says nothing.) */
function hidePage() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
  window.requestAnimationFrame = () => 0
  for (const each of document.getAnimations()) each.pause()
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Under which the app says that it has read every note once more (readNotesOnceOrch). It has a new one when all are to be
 *  read again, and then the kept room is of before: a reading in it would go on beside everything that is weighed. */
const readOnceKey = () => /NOTES_READ_ONCE_KEY = '([^']+)'/.exec(readFileSync(join(FRONTEND, 'src', 'services', 'orchestrators', 'vaultSyncOrch.ts'), 'utf8'))[1]

/** A room where the app has been before: the notes are in the cache, read once more, and the search index is written. */
async function prepare(folder, isReal) {
  const room = makeRoom({ size: isReal ? 'small' : 'lived' })
  try {
    if (isReal) writeRealVault(room)
    const { app } = await room.open()
    const page = await app.firstWindow()
    const index = join(room.vault, '.thinking-space', 'search-index', 'manifest.json')
    const most = isReal ? 1200 : 240
    for (let i = 0; i < most && !existsSync(index); i++) await sleep(1000)
    if (!existsSync(index)) throw new Error(`the search index was not written in ${most / 60} minutes`)
    await page.waitForFunction((key) => localStorage.getItem(key) === 'done', readOnceKey(), { timeout: most * 1000, polling: 1000 })
    await sleep(isReal ? 60_000 : 3000)
    await app.close().catch(() => undefined)
    await sleep(500)
    room.killAll()
    room.keep(folder)
  } finally { room.end() }
}

/** Sessions at work: transcripts that grow every second, and a note one of them writes every ten. Returns how to stop them. */
function busySessions(room, count) {
  const folder = join(room.home, '.claude', 'projects', '-made-up')
  mkdirSync(folder, { recursive: true })
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const line = (n, ms, i) => {
    const base = { sessionId: id(n), cwd: room.vault, timestamp: new Date(ms).toISOString(), uuid: `${n}-${ms}-${i}` }
    if (i % 40 === 0) return JSON.stringify({ ...base, type: 'user', message: { role: 'user', content: `Go on with part ${i}` } })
    const content = i % 10 === 5 ? [{ type: 'tool_use', id: `t${ms}${i}`, name: 'Edit', input: { file_path: join(room.vault, 'Garden plan.md') } }] : [{ type: 'text', text: 'the tide turns over the grey stones '.repeat(80) }]
    return JSON.stringify({ ...base, type: 'assistant', requestId: `r${n}-${ms}-${i}`, message: { role: 'assistant', model: 'claude-opus-5-6', content, usage: { input_tokens: 10, output_tokens: 90, cache_read_input_tokens: 9000 } } })
  }
  const file = (n) => join(folder, `${id(n)}.jsonl`)
  const LINES = 8500
  for (let n = 0; n < count; n++) writeFileSync(file(n), `${Array.from({ length: LINES }, (_, i) => line(n, Date.now() - (LINES - i) * 2000, i)).join('\n')}\n`)
  // Open ones as Claude Code notes them: a file for each running process, half of them at work.
  const records = join(room.home, '.claude', 'sessions')
  mkdirSync(records, { recursive: true })
  const programs = Array.from({ length: count }, () => spawn('/bin/sleep', ['3600'], { stdio: 'ignore' }))
  programs.forEach(({ pid }, n) => writeFileSync(join(records, `${pid}.json`), JSON.stringify({ pid, sessionId: id(n), cwd: room.vault, name: `made-up ${n}`, kind: 'interactive', status: n % 2 ? 'idle' : 'busy', statusUpdatedAt: Date.now() })))
  let turn = 0
  const beat = setInterval(() => {
    turn++
    for (let n = 0; n < count; n++) appendFileSync(file(n), `${line(n, Date.now(), turn)}\n`)
    if (turn % 10 === 0) writeFileSync(join(room.vault, 'Garden plan.md'), `# Garden plan\n\nWritten by a session, ${turn}.\n`)
  }, 1000)
  return () => { clearInterval(beat); for (const program of programs) program.kill() }
}

/** The animations that run now, named, with where they stand; one behind the screen says so. */
function moving() {
  const out = {}
  for (const each of document.getAnimations()) {
    if (each.playState !== 'running') continue
    const el = each.effect?.target
    const hidden = el?.closest('[aria-hidden="true"][inert], [inert]') ? ' (hidden place)' : ''
    const name = `${each.animationName ?? each.transitionProperty ?? 'script'} on ${el?.tagName?.toLowerCase()}.${String(el?.getAttribute('class') ?? '').slice(0, 50)}${hidden}`
    out[name] = (out[name] ?? 0) + 1
  }
  return out
}

const PARTS = ['start', 'page', 'places', 'use', 'rest']

/** The most the page may hold at any moment of a start with `--vault real`. Never raised to make a run pass. */
const MOST_AT_START_MB = 700

export async function weigh({ parts = [], throttle = 4, disk = 0, program = 0, rounds = 4, idleSeconds, profile = false, places = null, outFile = null, sessions = 0, vault = 'lived', anew = false }) {
  const wanted = (part) => !parts.length || parts.includes(part)
  const unknown = parts.filter((part) => !PARTS.includes(part))
  if (unknown.length) throw new Error(`No such part: ${unknown.join(', ')}. There are: ${PARTS.join(', ')}`)
  const restSeconds = idleSeconds ?? 120
  idleSeconds ??= 15
  const slowness = { LOOK_APP_DISK_MS: String(disk), LOOK_APP_PROGRAM_MS: String(program) }
  const isReal = vault === 'real'
  let pagePeak = 0
  // It was 1,600 to 1,860 MB until 2026-12-24, and 450 to 475 since: transcripts carried whole to the page.
  // Parsing every transcript anew is above it still, for some seconds after a new CACHE_VERSION.
  const checkPeak = () => { if (!anew && pagePeak > MOST_AT_START_MB) throw new Error(`The page held ${pagePeak} MB during the start; ${MOST_AT_START_MB} is the most it may. --profile says who asked for it.`) }
  const maker = isReal ? join(FRONTEND, 'scripts', 'look-app', 'realVault.mjs') : join(FRONTEND, 'scripts', 'look', 'fixtureVault.mjs')
  const lived = join(CACHE, `${vault}-${createHash('sha1').update(readFileSync(maker)).update(readOnceKey()).digest('hex').slice(0, 10)}`)
  if (!existsSync(lived)) await prepare(lived, isReal)
  if (wanted('places')) await holdPlaces({ from: lived, places, outFile: parts.length === 1 ? outFile : null })
  if (parts.length === 1 && parts[0] === 'places') return
  const room = makeRoom({ from: lived, env: slowness })
  // Three daily schedules, as a person may have: main asks launchd and pmset about them at the start.
  const schedules = join(room.home, 'Library', 'Application Support', 'thinking-space', 'state', 'schedules')
  mkdirSync(schedules, { recursive: true })
  for (const n of [1, 2, 3]) writeFileSync(join(schedules, `look-${n}.json`), JSON.stringify({ key: `look-${n}`, label: `look.job-${n}`, title: `Job ${n}`, enabled: true, managedBy: 'thinking-space', schedule: { kind: 'calendar', entries: [{ hour: 6 + n, minute: 0 }] }, execution: { kind: 'shell', command: '/bin/echo', args: [] } }))
  if (isReal) touchBusy(room)
  if (anew) for (const each of ['ai-activity-cache', 'ai-activity-cache.json']) rmSync(join(room.vault, '.thinking-space', each), { recursive: true, force: true })
  const stopSessions = sessions ? busySessions(room, sessions) : () => undefined
  const report = { throttle, disk, program, sessions, vault }
  const say = (name, value) => { report[name] = value; console.log(`${name}: ${JSON.stringify(value)}`) }
  try {
    let memory = null
    let making = null
    const open = async () => {
      const { app } = await room.open()
      if (isReal && (wanted('start') || wanted('use'))) memory = watchMemory(app, room)
      const page = await app.firstWindow()
      if (memory) await page.evaluate(() => { window.__long = []; new PerformanceObserver((list) => { for (const each of list.getEntries()) window.__long.push(Math.round(each.duration)) }).observe({ type: 'longtask', buffered: true }) }).catch(() => undefined)
      if (memory && profile) making = await watchMaking(await page.context().newCDPSession(page), { onlyHeld: !wanted('start') })
      page.setDefaultTimeout(60_000)
      await page.locator('a[href*="/settings"]').first().waitFor()
      return { app, page }
    }
    /** Quiet: no request of main and no long task for two seconds. */
    const quiet = async (app, page, most = 180) => {
      const started = Date.now()
      let last = ''
      let since = Date.now()
      while (Date.now() - started < most * 1000) {
        const now = JSON.stringify([(await counted(app)).ipc, await page.evaluate(() => window.__weigh?.tasks.length ?? 0)])
        if (now !== last) { last = now; since = Date.now() }
        if (Date.now() - since > 2000) break
        await sleep(200)
      }
      return since - started
    }

    // 2. An everyday start, unslowed: what main does before the window.
    const { app, page } = await open()
    await page.context().addInitScript(watchPage)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    if (wanted('start')) {
    say('start, main (ms since the process began)', await counted(app).then(({ at, programs, programsBeforeWindow }) => ({ ...at, programs, programsBeforeWindow })))
    say('start, quiet after ms', await quiet(app, page))
    if (memory) {
      await sleep(Math.max(0, 40_000 - await page.evaluate(() => performance.now())))
      const through = await memory.stop()
      say('memory through the first 40 s', through)
      pagePeak = through.peak.Tab?.mb ?? Infinity
      say('transcripts read (ms since the process began)', (await counted(app)).pieces ?? 'none')
      say('longest tasks of the page (ms)', await page.evaluate(() => (window.__long ?? []).sort((a, b) => b - a).slice(0, 5)))
      if (making) console.log(`who asked for it:\n  ${(await making()).join('\n  ')}`)
    }
    say('start, asked of main', (await counted(app)).ipc)
    say('start, files main read', (await counted(app)).disk)
    say('memory after the start', await processes(app, room))
    say('memory after the start, total MB', total(report['memory after the start']))
    say('idle after the start (processor seconds)', await idle(app, room, idleSeconds))
    if (profile) say('busy after the start', await profiled(cdp, 3000))
    } else await quiet(app, page)

    // 3. The page on a slow processor: loaded again as at a start, on Home and on a note.
    if (wanted('page')) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
    const metric = async (name) => (await cdp.send('Performance.getMetrics')).metrics.find((each) => each.name === name).value
    const editable = (at) => at.getByRole('button', { name: 'Edit file' })
    for (const [name, route, shown] of [['home', '/'], ['a PDF', fileRoute('Files/A page.pdf'), (at) => at.locator('.ltm-app-main canvas')], ['a note', fileRoute('Every shape.md'), editable], ['the long note', fileRoute('Long note.md'), editable]]) {
      await page.evaluate((to) => { location.hash = to }, route)
      const before = (await counted(app)).ipc
      await page.reload()
      await page.locator('a[href*="/settings"]').first().waitFor()
      if (shown) await shown(page).first().waitFor()
      const ready = await page.evaluate(() => Math.round(performance.now()))
      const settled = await quiet(app, page)
      say(`slow page, ${name}`, {
        firstWords: await page.waitForFunction(() => window.__weigh.at.words).then((at) => at.jsonValue()), // a window nobody sees paints nothing, so the browser's own first paint never comes
        ready, quietAfter: ready + settled,
        ...await page.evaluate(() => { const tasks = window.__weigh.tasks.map(([, ms]) => ms); return { rail: window.__weigh.at.rail, longest: Math.round(Math.max(0, ...tasks)), blocked: Math.round(tasks.reduce((a, b) => a + b, 0)) } }),
        script: Number((await metric('ScriptDuration')).toFixed(1)), asked: Object.values(lessThan(before, (await counted(app)).ipc)).reduce((a, b) => a + b, 0),
      })
    }

    // Search, from the key to the box and from the words to a file with that name.
    const until = async (seen) => { const from = await page.evaluate(() => performance.now()); await page.waitForFunction(seen, null, { polling: 'raf' }); return Math.round(await page.evaluate(() => performance.now()) - from) }
    await page.keyboard.press('Meta+k')
    const opens = await until(() => document.activeElement?.closest('[role="dialog"]'))
    if (await page.evaluate(() => document.querySelector('[role="dialog"]')?.innerText.includes('Garden plan'))) throw new Error('the note searched for is listed before anything is typed')
    await page.keyboard.insertText('garden plan') // at once: letter by letter, it is found before the last
    say('slow page, search (ms)', { opens, found: await until(() => document.querySelector('[role="dialog"]')?.innerText.includes('Garden plan')) })
    await page.keyboard.press('Escape')

    // 4. Typing and scrolling in the long note.
    const frames = (job) => page.evaluate(async (source) => {
      const gaps = []
      let last = performance.now()
      let on = true
      const tick = (now) => { gaps.push(now - last); last = now; if (on) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
      await new Function(`return (${source})()`)()
      on = false
      return gaps.slice(1)
    }, String(job))
    const scroll = async () => {
      const boxes = [...document.querySelectorAll('.ltm-app-main *')].filter((el) => el.scrollHeight > el.clientHeight + 2000 && /(auto|scroll)/.test(window.getComputedStyle(el).overflowY) && el.clientWidth > 400)
      const box = boxes.sort((a, b) => b.scrollHeight - a.scrollHeight)[0]
      if (!box) throw new Error('nothing to scroll')
      for (let i = 0; i < 150; i++) { box.scrollTop += 60; await new Promise((done) => requestAnimationFrame(done)) }
    }
    const feel = (gaps) => ({ frames: gaps.length, median: Math.round(middle(gaps, 0.5)), p95: Math.round(middle(gaps, 0.95)), worst: Math.round(Math.max(...gaps)), late: gaps.filter((gap) => gap > 34).length })
    say('slow page, scrolling the long note (ms between frames)', feel(await frames(scroll)))
    await page.getByRole('button', { name: 'Edit file' }).first().click()
    await page.locator('.cm-content').first().waitFor()
    await quiet(app, page)
    say('slow page, scrolling it while editing', feel(await frames(scroll)))
    await page.locator('.cm-content').first().click()
    await page.evaluate(() => { window.__weigh.keys = [] })
    await page.keyboard.type('the tide comes in and the rover waits by the crater for a signal ', { delay: 90 })
    await sleep(500)
    const keys = await page.evaluate(() => window.__weigh.keys)
    say('slow page, typing (ms from key to picture; 65 keys)', { slowKeys: keys.length, median: middle(keys, 0.5), p95: middle(keys, 0.95), worst: Math.max(0, ...keys) })
    await page.keyboard.press('Meta+s')
    await quiet(app, page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    }
    if (parts.includes('rest')) {
      const context = page.context()
      await context.addInitScript(countPage)
      let sent = []
      await cdp.send('Network.enable')
      cdp.on('Network.requestWillBeSent', ({ request }) => sent.push(request.url.slice(0, 120)))
      const look = async () => ({ held: await processes(app, room), main: await counted(app), page: await page.evaluate(() => ({ ...window.__rest })) })
      const least = (list) => Object.fromEntries(Object.entries(list).sort((a, b) => b[1] - a[1]).slice(0, 25))
      for (const place of places ?? ['/', fileRoute('Every shape.md')]) {
        await page.evaluate((to) => { location.hash = to }, place)
        await page.reload()
        await page.locator('a[href*="/settings"]').first().waitFor()
        await quiet(app, page)
        await sleep(75_000) // what is put off until after a start, the search index last, is not rest
        for (const [name, turn] of [['in front', null], ['behind another window', leavePage], ['hidden', hidePage]]) {
          if (turn) await page.evaluate(turn)
          await sleep(turn === hidePage ? 15_000 : 5000)
          sent = []
          const before = await look()
          await sleep(restSeconds * 1000)
          const after = await look()
          const cpu = Object.fromEntries(Object.entries(after.held).map(([kind, row]) => [kind, Number((row.cpu - (before.held[kind]?.cpu ?? 0)).toFixed(2))]))
          console.log(`\n${place}, ${name}, ${restSeconds} s`)
          say(`rest ${place} ${name}`, {
            processorSeconds: cpu, share: `${(100 * Object.values(cpu).reduce((a, b) => a + b, 0) / restSeconds).toFixed(2)}%`,
            memory: Object.fromEntries(Object.entries(after.held).map(([kind, row]) => [kind, `${before.held[kind]?.mb ?? 0} -> ${row.mb} MB`])),
            page: least(lessThan(before.page, after.page)), main: least(lessThan(before.main.ran, after.main.ran)),
            asked: lessThan(before.main.ipc, after.main.ipc), files: least(lessThan(before.main.files, after.main.files)), programs: after.main.programs - before.main.programs, network: [...sent, ...Object.keys(lessThan(before.main.net, after.main.net))],
            moving: await page.evaluate(moving),
          })
        }
      }
    }
    const go = async (hash, wait = 900) => { await page.evaluate((to) => { location.hash = to }, hash); await sleep(wait) }
    checkPeak()
    if (!wanted('use')) return

    // 5. An hour's worth of use, squeezed: every place, several notes, over and over.
    await cdp.send('HeapProfiler.collectGarbage')
    await sleep(35_000)
    say('memory before use, collected', await processes(app, room))
    const pagePid = (await askMain(app, ({ app: main }) => main.getAppMetrics().find((each) => each.type === 'Tab')?.pid))
    say('the page before use, by kind', await memoryKinds(pagePid))
    for (let i = 0; i < rounds; i++) {
      for (let n = 0; n < 6; n++) { const at = i * 6 + n; await go(fileRoute(`Areas/${1 + (at % 10)} ${['Understanding', 'Pictures', 'Books', 'Letters', 'Research', 'Engineering', 'Journal', 'Travel', 'Music', 'Garden'][at % 10]}/${['Understanding', 'Pictures', 'Books', 'Letters', 'Research', 'Engineering', 'Journal', 'Travel', 'Music', 'Garden'][at % 10]} note ${1 + (at % 4)}.md`), 500) }
      await go(fileRoute('Files/A page.pdf'))
      await go(fileRoute('Long note.md'))
      for (const place of ['/', '/thinking-organizer', '/reading', '/feed', '/vault-graph', '/settings', '/new-thought', '/']) await go(place)
      if (isReal) {
        // What is still held, round by round: read right after a collection, it needs no wait as the footprint does.
        await cdp.send('HeapProfiler.collectGarbage')
        const { usedSize, embedderHeapUsedSize = 0, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage')
        const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
        const inMb = (bytes) => Math.round(bytes / 1e5) / 10
        say(`held after round ${i + 1}`, { js: inMb(usedSize), elements: inMb(embedderHeapUsedSize), buffers: inMb(backingStorageSize), nodes, listeners: jsEventListeners, main: Math.round((await processes(app, room)).Browser?.mb ?? 0) })
      }
    }
    await quiet(app, page)
    if (memory && !wanted('start')) say('memory through all of it', await memory.stop())
    say(`memory after ${rounds} rounds of use`, await processes(app, room))
    say('memory after use, total MB', total(report[`memory after ${rounds} rounds of use`]))
    say('the page after use', Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.filter(({ name }) => ['JSHeapUsedSize', 'Nodes', 'JSEventListeners'].includes(name)).map(({ name, value }) => [name, name === 'JSHeapUsedSize' ? Math.round(value / 1e6) : value])))

    // What was let go but not yet collected can be 200 MB a moment after use, and differs from run to run: compare this one.
    // V8 gives a worker's or its own emptied heap back some 25 s after the last touch: looked at sooner, 100 MB and more seemed held.
    await sleep(6000)
    await cdp.send('HeapProfiler.collectGarbage')
    await sleep(35_000)
    say('memory after use, collected', await processes(app, room))
    say('the page after use, by kind', await memoryKinds(pagePid))
    if (making && !wanted('start')) console.log(`who made what is still held:\n  ${(await making()).join('\n  ')}`)

    // 6. Nobody touches it: a minute in front, a minute hidden.
    await sleep(3000)
    say('idle in front (processor seconds)', await idle(app, room, idleSeconds))
    if (profile) say('busy in front', await profiled(cdp, 3000))
    await page.evaluate(hidePage)
    await sleep(3000)
    say('idle hidden (processor seconds)', await idle(app, room, idleSeconds))
    if (profile) say('busy hidden', await profiled(cdp, 3000))
    say('memory when hidden', await processes(app, room))
    say('memory when hidden, total MB', total(report['memory when hidden']))
  } finally {
    stopSessions()
    if (outFile) writeFileSync(outFile, JSON.stringify(report, null, 2))
    room.end()
  }
}
