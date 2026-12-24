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
import { join, relative } from 'node:path'
import { FRONTEND, makeRoom } from './copy.mjs'
import { usedTabData } from './usedTabData.mjs'
import { watchMaking } from './watchMemory.mjs'

const PLACES = ['/', '/thinking-space', '/thinking-space?file=Every%20shape.md', '/new-thought', '/reading', '/feed', '/vault-graph', '/settings', '/ai/schedules', '/ai-activity', '/worked-on', '/board']
const OTHER = 'any other place'
/** How far one run is from the next, on five runs of all places (2026-12-24). The graphics process keeps one window-sized
 *  picture more or not, from run to run. */
const NOISE = { made: (mb) => 4 + mb * 0.15, grows: () => 1.5, keeps: () => 2, graphics: () => 50 }
const UNITS = Object.keys(NOISE)
const ROOMS = 8
const ROUNDS = 5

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

/** What moves now, by name: also in a place that is kept behind this one. */
function moving() {
  return [...new Set(document.getAnimations().filter((each) => each.playState === 'running').map((each) => {
    const el = each.effect?.target
    return `${each.animationName ?? each.transitionProperty ?? 'script'} on ${el?.tagName?.toLowerCase()}.${String(el?.getAttribute('class') ?? '').slice(0, 50)}`
  }))]
}

const isAllowed = (name, allowed) => allowed.some((each) => name.startsWith(each))

async function measure({ page, cdp, graphics }, place, allowed) {
  const go = (to) => page.evaluate((hash) => { location.hash = hash }, to)
  const away = place === '/settings' ? '/board' : '/settings'
  const held = async () => {
    for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize, embedderHeapUsedSize = 0, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage')
    return (usedSize + embedderHeapUsedSize + backingStorageSize) / 1e6
  }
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

/** The limits, each lowered to what was measured and the noise where that fell by more than the noise: following every
 *  lucky run down would make the check fail by chance. */
export function lowerLimits(limits, measured) {
  const next = (unit, limit, mb) => (limit > limitOf(unit, mb) + NOISE[unit](Math.max(0, mb)) ? limitOf(unit, mb) : limit)
  return Object.fromEntries(Object.entries(limits).map(([place, limit]) => [place, measured[place]
    ? { ...limit, ...Object.fromEntries(UNITS.map((unit) => [unit, next(unit, limit[unit], measured[place][unit])])) }
    : limit]))
}

/** Measures `places` (all of them, and every tab in the side rail) and throws when one is over its limit. */
export async function holdPlaces({ from, places = null, outFile = null }) {
  const started = Date.now()
  const files = await usedTabData(join(FRONTEND, 'src', 'personal_extension'))
  const lists = limitFiles()
  const all = Object.assign({}, ...lists.map(({ limits }) => limits).reverse())
  const measured = {}
  const queue = [...(places ?? PLACES)]
  let tabsAsked = places !== null
  const lane = async () => {
    const room = makeRoom({ from, files })
    try {
      const { app } = await room.open()
      const page = await app.firstWindow()
      page.setDefaultTimeout(30_000)
      await app.evaluate(({ BrowserWindow }) => { for (const each of BrowserWindow.getAllWindows()) each.setContentSize(1440, 900) })
      await page.context().addInitScript(watchPage)
      await page.locator('a[href*="/settings"]').first().waitFor()
      if (!tabsAsked) {
        tabsAsked = true
        const tabs = await page.evaluate(() => [...document.querySelectorAll('a[href*="#/tab/"]')].map((each) => each.getAttribute('href').split('#')[1].split('?')[0]))
        queue.push(...new Set(tabs))
      }
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('HeapProfiler.enable')
      const graphics = await app.evaluate(({ app: main }) => main.getAppMetrics().find(({ type }) => type === 'GPU').pid)
      await sleep(4000) // the new files are taken in
      for (let place = queue.shift(); place; place = queue.shift()) {
        const now = measured[place] = await measure({ page, cdp, graphics }, place, (all[place] ?? all[OTHER]).moves ?? [])
        console.log(`${place.padEnd(40)} made ${now.made.toFixed(0).padStart(4)}  grows ${now.grows.toFixed(1).padStart(5)}  keeps ${now.keeps.toFixed(1).padStart(5)}  graphics ${now.graphics.toFixed(0).padStart(4)}${now.moves.length ? `  moves ${now.moves.length}` : ''}`)
      }
    } finally { room.end() }
  }
  await Promise.all(Array.from({ length: Math.min(ROOMS, places?.length ?? ROOMS) }, (_, i) => sleep(i * 700).then(lane)))

  const over = Object.entries(measured).flatMap(([place, now]) => overLimits(place, now, all))
  for (const { file, limits } of lists) {
    const after = `${JSON.stringify(lowerLimits(limits, measured), null, 1)}\n`
    if (after === `${JSON.stringify(limits, null, 1)}\n`) continue
    writeFileSync(file, after)
    console.log(`Saved lower: ${relative(FRONTEND, file)}. Commit it with your change.`)
  }
  if (outFile) writeFileSync(outFile, JSON.stringify(measured, null, 2))
  console.log(`${Object.keys(measured).length} places in ${Math.round((Date.now() - started) / 1000)} s`)
  if (over.length) throw new Error(`Heavier than it may be (docs/workflows/find-what-holds-memory.md):\n  ${over.join('\n  ')}`)
}
