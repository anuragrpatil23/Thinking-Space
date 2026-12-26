// `npm run look:app -- weigh places`: what each place and each personal tab costs, against its limit (placeLimits.json).
// Every place is opened five times in a page that was just loaded, on 5,000 made-up notes and tabs in use (usedTabData.mjs):
//   made      MB made on the first opening, what was thrown away included
//   grows     MB more held after the fifth time than after the second: held by something nobody lets go of
//   keeps     MB more held at the end than before the first, with the place left
//   graphics  MB of the graphics process while the place is in front and nobody touches it
//   moves     what still runs after a minute untouched, by name (an animation, a timer or frame of more than one a second);
//             a limit's own `moves` names what may
// A limit is what was measured and the noise of three runs. It goes down by itself and never up; a place without a line
// of its own has the one of "any other place". A repository of personal tabs may have a placeLimits.json of its own beside its tabs.
/* global window, document, location, performance, Event -- used in the page */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join, relative } from 'node:path'
import { waitForTurn } from '../one-check.mjs'
import { FRONTEND, makeRoom } from './copy.mjs'
import { usedTabData } from './usedTabData.mjs'
import { watchMaking } from './watchMemory.mjs'

const PLACES = ['/', '/thinking-space', '/thinking-space?file=Every%20shape.md', '/new-thought', '/reading', '/feed', '/vault-graph', '/settings', '/ai/schedules', '/ai-activity', '/worked-on', '/board']
const OTHER = 'any other place'
/** How far one run is from the next, on five runs of all places (2026-12-24). The graphics process was
 *  6 MB apart at most once each place was weighed some seconds after a drawing, but the graph once 18 (2026-12-25). What is still held went from 6 to 11 MB on the graph with nothing changed. */
const NOISE = { made: (mb) => 4 + mb * 0.15, grows: () => 1.5, keeps: (mb) => 3 + mb * 0.5, graphics: (mb) => 4 + mb * 0.12 }
const UNITS = Object.keys(NOISE)
/** Told and not saved: there are hours in which all places take a sixth less at once, and that says nothing of a change. */
const ONLY_TOLD = 'graphics'
const ROOMS = 8
const ROUNDS = 5
/** On a computer at work with something else: a start took over 20 s beside the whole check. */
const START_MS = 90_000
const PLACE_MS = 240_000
/** One room alone keeps one or two processors busy. More than this share of all is somebody else. */
const BUSY = 0.6

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const megabytes = (pid) => {
  const [, amount, unit] = /phys_footprint: ([\d.]+) (KB|MB|GB)/.exec(execFileSync('/usr/bin/footprint', ['-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) ?? []
  return Number(amount) * { KB: 1 / 1024, MB: 1, GB: 1024 }[unit]
}

/** In the page before the app's own code: timers and frames by who asked. From `__restsSoon` on, what waits up to a minute (decoration, to rest) waits three seconds. */
function watchPage() {
  if (window.top !== window) return
  const ran = window.__ran = {}
  const from = () => (new Error().stack ?? '').split('\n').slice(3).map((line) => line.trim().replace(/^at /, '').replace(/ltm-app:\/\/-\/(assets\/)?/, '')).filter((line) => !line.includes('<anonymous>')).slice(0, 2).join(' < ')
  for (const kind of ['setTimeout', 'setInterval', 'requestAnimationFrame']) {
    const real = window[kind].bind(window)
    window[kind] = (job, ...rest) => {
      if (kind === 'setTimeout' && window.__restsSoon && rest[0] >= 10_000 && rest[0] <= 60_000) rest[0] = 3000
      if (typeof job !== 'function') return real(job, ...rest)
      const key = `${kind} ${from()}`
      return real((...given) => { ran[key] = (ran[key] ?? 0) + 1; return job(...given) }, ...rest)
    }
  }
}

/** A few frames of one dot in the corner. */
function drawDot() {
  return new Promise((done) => {
    const dot = document.createElement('div')
    dot.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;background:#808080'
    document.body.append(dot)
    let frames = 0
    const next = () => { dot.style.opacity = String(0.5 + (frames % 2) / 10); if (++frames < 10) window.requestAnimationFrame(next); else { dot.remove(); done() } }
    window.requestAnimationFrame(next)
  })
}

/** What moves now, by name: also in a place that is kept behind this one. */
function moving() {
  return [...new Set(document.getAnimations().filter((each) => each.playState === 'running').map((each) => {
    const el = each.effect?.target
    return `${each.animationName ?? each.transitionProperty ?? 'script'} on ${el?.tagName?.toLowerCase()}.${String(el?.getAttribute('class') ?? '').slice(0, 50)}`
  }))]
}

/** The number `read` gives once it stands still: three readings in a row within a tenth of a MB. The app goes on for some
 *  seconds after a page is loaded or left, and a reading taken in that time fell on either side of a step: Reading kept
 *  3.9 to 5.9 MB from run to run with nothing changed (2026-12-26). One that never stands still is told by its last. */
export async function settled(read, wait, most = 15) {
  const seen = [await read()]
  while (seen.length < most) {
    await wait()
    seen.push(await read())
    const last = seen.slice(-3)
    if (last.length === 3 && Math.max(...last) - Math.min(...last) < 0.1) break
  }
  return seen[seen.length - 1]
}

const isAllowed = (name, allowed) => allowed.some((each) => name.startsWith(each))

async function measure({ page, cdp, graphics }, place, allowed) {
  const go = (to) => page.evaluate((hash) => { location.hash = hash }, to)
  const away = place === '/settings' ? '/board' : '/settings'
  const heldNow = async () => {
    for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize, embedderHeapUsedSize = 0, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage')
    return (usedSize + embedderHeapUsedSize + backingStorageSize) / 1e6
  }
  const held = () => settled(heldNow, () => sleep(1000))
  /** No long work and no new words for half a second. */
  const quiet = (most) => page.evaluate(async (most) => {
    const end = performance.now() + most
    let [last, since] = ['', performance.now()]
    while (performance.now() < end && performance.now() - since < 500) {
      const before = performance.now()
      await new Promise((done) => setTimeout(done, 50))
      const now = String(document.body.innerText.length)
      if (now !== last || performance.now() - before > 120) { last = now; since = performance.now() }
    }
  }, most)

  await go(away)
  await page.reload()
  await page.locator('a[href*="/settings"]').first().waitFor()
  await quiet(6000)
  await sleep(1500)
  const before = await held()
  const makers = await watchMaking(cdp)
  await go(place)
  await quiet(6000)
  const making = await makers()
  await go(away)
  await quiet(1500)
  let second = 0
  let growing = null
  for (let round = 2; round <= ROUNDS; round++) {
    await go(place)
    await quiet(1500)
    await go(away)
    await quiet(1500)
    if (round === 2) { second = await held(); growing = await watchMaking(cdp, { onlyHeld: true }) }
  }
  const growers = await growing()
  const last = await held()
  await page.evaluate(() => { window.__restsSoon = true })
  await go(place)
  await sleep(500)
  await page.evaluate(() => window.dispatchEvent(new Event('pointermove'))) // counts from now
  await sleep(5500)
  /** What ran in the next three seconds. */
  const moves = async () => {
    await page.evaluate(() => { for (const key of Object.keys(window.__ran)) delete window.__ran[key] })
    await sleep(3000)
    const ran = await page.evaluate(() => window.__ran)
    return [...await page.evaluate(moving), ...Object.entries(ran).filter(([, times]) => times > 3).map(([name, times]) => `${name} (${times} in 3 s)`)]
  }
  // What ends by itself is waited for (the graph's first layout, 10 s); what is still there then does not end.
  let still = await moves()
  for (let i = 0; i < 6 && still.some((name) => !isAllowed(name, allowed)); i++) still = await moves()
  // The graphics process keeps one or two spare pictures of the whole window (5 to 11 MB) from the last time the page
  // drew, or not, by chance; they go some seconds after a drawing. And macOS takes back what the last change of place
  // gave up in steps, 3 MB at 6 s, 6 at 12 and 3 between 26 and 36 (every place alike, 2026-12-25). So every place is weighed after the last:
  // at 6 s the same page was over its limit or under it, by which side of the step the reading fell.
  await page.evaluate(drawDot)
  await sleep(40_000)
  let least = Infinity
  for (let i = 0; i < 4; i++) { least = Math.min(least, megabytes(graphics)); await sleep(150) }
  return {
    made: making.total, grows: last - second, keeps: last - before, graphics: least,
    moves: still,
    makers: making.slice(0, 4), growers: growers.slice(0, 4),
  }
}

/** The limit files: the app's own, then one beside each folder of personal tabs that has one. */
function limitFiles() {
  const root = join(FRONTEND, 'src', 'personal_extension')
  const beside = readdirSync(root).filter((each) => !each.includes('.')).map((each) => join(realpathSync(join(root, each)), 'placeLimits.json')).filter(existsSync)
  return [join(FRONTEND, 'scripts', 'look-app', 'placeLimits.json'), ...beside].filter(existsSync).map((file) => ({ file, limits: JSON.parse(readFileSync(file, 'utf8')) }))
}

const largest = (lines = []) => { const named = lines.filter((line) => !line.startsWith('0 MB')).slice(0, 4); return named.length ? `\n      most of it: ${named.join('\n                  ')}` : '' }

/** What is over its limit, each with the number, the limit and who made or held most. */
export function overLimits(place, now, limits) {
  const limit = limits[place] ?? limits[OTHER]
  const why = { made: now.makers, keeps: [...now.growers, ...now.makers], grows: now.growers }
  const says = { made: 'made on opening', grows: 'more held after the fifth time than after the second', keeps: 'still held after leaving it', graphics: 'held by the graphics process with nobody touching it' }
  const over = UNITS.filter((unit) => now[unit] > limit[unit])
    .map((unit) => `${place}: ${Math.round(now[unit])} MB ${says[unit]}; the limit is ${limit[unit]}${largest(why[unit])}`)
  const moves = now.moves.filter((name) => !isAllowed(name, limit.moves ?? []))
  return moves.length ? [...over, `${place}: still runs after a minute untouched: ${moves.join('; ')}`] : over
}

const limitOf = (unit, mb) => Math.ceil(Math.max(0, mb) + NOISE[unit](Math.max(0, mb)))

/** What was measured and the noise, where that fell by more than the noise: following every lucky run down would make
 *  the check fail by chance. */
const next = (unit, limit, mb) => (limit > limitOf(unit, mb) + NOISE[unit](Math.max(0, mb)) ? limitOf(unit, mb) : limit)

/** The limits, each lowered so, but for the graphics. */
export function lowerLimits(limits, measured) {
  return Object.fromEntries(Object.entries(limits).map(([place, limit]) => [place, measured[place]
    ? { ...limit, ...Object.fromEntries(UNITS.map((unit) => [unit, unit === ONLY_TOLD ? limit[unit] : next(unit, limit[unit], measured[place][unit])])) }
    : limit]))
}

/** The graphics limits that could be lower, in words for whoever changed the graphics and wants to hold on to it. */
export function graphicsToLower(limits, measured) {
  return Object.entries(limits).flatMap(([place, limit]) => {
    const could = measured[place] ? next(ONLY_TOLD, limit[ONLY_TOLD], measured[place][ONLY_TOLD]) : limit[ONLY_TOLD]
    return could < limit[ONLY_TOLD] ? [`${place} ${limit[ONLY_TOLD]} to ${could}`] : []
  })
}

const row = (place, now) => `${place.padEnd(40)} made ${now.made.toFixed(0).padStart(4)}  grows ${now.grows.toFixed(1).padStart(5)}  keeps ${now.keeps.toFixed(1).padStart(5)}  graphics ${now.graphics.toFixed(0).padStart(4)}${now.moves.length ? `  moves ${now.moves.length}` : ''}`

/** Ended also when the run is stopped from outside. */
const openRooms = new Set()
process.once('exit', () => { for (const room of openRooms) room.end() })

/** The hidden app, open and settled, for one place after another. `onTabs` is told the tabs in its side rail. */
async function openRoom({ from, files, onTabs }) {
  const room = makeRoom({ from, files })
  openRooms.add(room)
  const end = () => { openRooms.delete(room); room.end() }
  try {
    // One scale for every run: on a sharp screen each picture of the window is four times as large, and the same
    // page took 155 MB beside 65 (2026-12-25), so the limits said which screen the Mac had, not what the app held.
    const { app } = await room.open(['--force-device-scale-factor=1'], START_MS)
    const page = await app.firstWindow({ timeout: START_MS })
    page.setDefaultTimeout(60_000)
    await app.evaluate(({ BrowserWindow }) => { for (const each of BrowserWindow.getAllWindows()) each.setContentSize(1440, 900) })
    await page.context().addInitScript(watchPage)
    await page.locator('a[href*="/settings"]').first().waitFor()
    onTabs(await page.evaluate(() => [...document.querySelectorAll('a[href*="#/tab/"]')].map((each) => each.getAttribute('href').split('#')[1].split('?')[0])))
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('HeapProfiler.enable')
    const graphics = await app.evaluate(({ app: main }) => main.getAppMetrics().find(({ type }) => type === 'GPU').pid)
    await sleep(4000) // the new files are taken in
    return { page, cdp, graphics, end }
  } catch (error) { end(); throw error }
}

const within = (ms, job) => {
  let alarm
  return Promise.race([job, new Promise((_, fail) => { alarm = setTimeout(() => fail(new Error(`no answer in ${ms / 1000} s`)), ms) })]).finally(() => clearTimeout(alarm))
}

/** Does `weighOne(room, place)` for each place of `queue`, in several rooms. A place that breaks off is done once more, in a
 *  new room; gives those that broke off twice, by name, with the reason. */
export async function throughPlaces({ queue, rooms, open, weighOne, say = console.log }) {
  const tries = new Map()
  const broke = []
  const lane = async () => {
    let room = null
    try {
      for (let place = queue.shift(); place; place = queue.shift()) {
        try {
          room ??= await open()
          await weighOne(room, place)
        } catch (error) {
          room?.end()
          room = null
          const why = String(error?.message ?? error).split('\n')[0]
          const times = (tries.get(place) ?? 0) + 1
          tries.set(place, times)
          if (times < 2) { say(`${place}: broke off (${why}); once more`); queue.push(place) } else broke.push(`${place}: could not be weighed, twice: ${why}`)
        }
      }
    } finally { room?.end() }
  }
  await Promise.all(Array.from({ length: rooms }, (_, i) => sleep(i * 700).then(lane)))
  return broke
}

/** How much of all processors was in use since the call before, 0 to 1. */
function processorWatch() {
  const read = () => cpus().reduce(([idle, all], { times }) => [idle + times.idle, all + Object.values(times).reduce((a, b) => a + b, 0)], [0, 0])
  let before = read()
  return () => { const now = read(); const [idle, all] = [now[0] - before[0], now[1] - before[1]]; before = now; return all ? 1 - idle / all : 0 }
}

/** Measures `places` (all of them, and every tab in the side rail) and throws when one is over its limit. */
export async function holdPlaces({ from, places = null, outFile = null }) {
  // Not beside `npm run check`, which keeps every core busy: one of them after the other, whoever started first.
  const leaveTurn = await waitForTurn(FRONTEND)
  try { await weighPlaces({ from, places, outFile }) } finally { leaveTurn() }
}

async function weighPlaces({ from, places, outFile }) {
  const started = Date.now()
  const files = await usedTabData(join(FRONTEND, 'src', 'personal_extension'))
  const lists = limitFiles()
  const all = Object.assign({}, ...lists.map(({ limits }) => limits).reverse())
  const measured = {}
  const queue = [...(places ?? PLACES)]
  let tabsAsked = places !== null
  const open = () => openRoom({ from, files, onTabs: (tabs) => { if (!tabsAsked) queue.push(...new Set(tabs)); tabsAsked = true } })
  const weighOne = async (room, place) => {
    const now = measured[place] = await within(PLACE_MS, measure(room, place, (all[place] ?? all[OTHER]).moves ?? []))
    console.log(row(place, now))
  }
  const broke = await throughPlaces({ queue, rooms: Math.min(ROOMS, places?.length ?? ROOMS), open, weighOne })

  // What is over is weighed again with nothing beside it: only that counts.
  const over = () => Object.entries(measured).flatMap(([place, now]) => overLimits(place, now, all))
  const again = Object.keys(measured).filter((place) => overLimits(place, measured[place], all).length > 0)
  let isBusy = false
  if (again.length) {
    console.log(`over the limit, weighed again alone: ${again.join(', ')}`)
    const share = processorWatch()
    broke.push(...await throughPlaces({ queue: [...again], rooms: 1, open, weighOne }))
    const used = share()
    isBusy = used > BUSY
    console.log(`the processors were ${Math.round(used * 100)}% in use meanwhile`)
  }
  if (!isBusy) for (const { file, limits } of lists) {
    const could = graphicsToLower(limits, measured)
    if (could.length) console.log(`graphics could be lower in ${relative(FRONTEND, file)}, by hand and only when this change is why: ${could.join(', ')}`)
    const after = `${JSON.stringify(lowerLimits(limits, measured), null, 1)}\n`
    if (after === `${JSON.stringify(limits, null, 1)}\n`) continue
    writeFileSync(file, after)
    console.log(`Saved lower: ${relative(FRONTEND, file)}. Commit it with your change.`)
  }
  if (outFile) writeFileSync(outFile, JSON.stringify(measured, null, 2))
  console.log(`${Object.keys(measured).length} places in ${Math.round((Date.now() - started) / 1000)} s`)
  if (broke.length) throw new Error(`Not weighed:\n  ${broke.join('\n  ')}`)
  if (!over().length) return
  if (isBusy) { console.log(`TOO BUSY TO WEIGH: this computer was at work with something else, so this says nothing. Run it again when it is quiet:\n  ${over().join('\n  ')}`); return }
  throw new Error(`Heavier than it may be (docs/workflows/find-what-holds-memory.md):\n  ${over().join('\n  ')}`)
}
