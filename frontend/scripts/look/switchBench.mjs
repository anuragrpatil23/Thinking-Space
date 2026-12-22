// Times every switch between the rail's places on the made-up vault: `npm run look -- switch`.
// Each place is visited twice round (first visit, then return visit). For each switch it reports
// the time from the click to the first frame the browser could draw, the time until the screen
// stopped changing (settled), the longest task that blocked the page, and the work done: files
// read, folders listed, React commits and code chunks fetched. The counts are what to compare
// between runs; times on a busy machine move about.

/* global window, document, performance, requestAnimationFrame, PerformanceObserver, MutationObserver, FileSystemFileHandle, FileSystemDirectoryHandle */

const QUIET_MS = 500
const LIMIT_MS = 20000

/** Counters installed in the page before any app code runs. */
export function installSwitchProbe() {
  const probe = { rendered: 0, byName: {}, byRegion: {}, reads: 0, lists: 0, commits: 0, longTasks: [], lastMutation: 0, chunks: 0 }
  window.__switchProbe = probe
  const getFile = FileSystemFileHandle.prototype.getFile
  FileSystemFileHandle.prototype.getFile = function (...args) { probe.reads++; return getFile.apply(this, args) }
  for (const name of ['entries', 'values', 'keys']) {
    const original = FileSystemDirectoryHandle.prototype[name]
    if (original) FileSystemDirectoryHandle.prototype[name] = function (...args) { probe.lists++; return original.apply(this, args) }
  }
  // React reports each commit to the devtools hook when one is present.
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers: new Map(),
    inject() { return 1 }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) {
      probe.commits++
      probe.lastMutation = Math.max(probe.lastMutation, performance.now())
      // Components that ran this commit: mounted now, or did work (React's PerformedWork flag).
      const stack = [[root.current, 'shell']]
      while (stack.length) {
        const [f, at] = stack.pop()
        let region = at
        if (f.tag === 5 && f.memoizedProps) {
          const pr = f.memoizedProps
          if (pr['aria-hidden'] === true && at === 'main') region = 'hidden'
          else if (pr['data-ltm-nav-region']) region = String(pr['data-ltm-nav-region'])
          else if (typeof pr.className === 'string' && pr.className.includes('ltm-app-main')) region = 'main'
        }
        if ((f.tag === 0 || f.tag === 1 || f.tag === 11 || f.tag === 15) && (f.alternate === null || (f.flags & 1))) {
          probe.rendered++
          probe.byRegion[region] = (probe.byRegion[region] || 0) + 1
          const t = f.type
          const name = (t && (t.displayName || t.name || (t.render && (t.render.displayName || t.render.name)))) || 'anon'
          probe.byName[name] = (probe.byName[name] || 0) + 1
        }
        if (f.sibling) stack.push([f.sibling, at])
        if (f.child) stack.push([f.child, region])
      }
    },
  }
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) probe.longTasks.push([e.startTime, e.duration]) }).observe({ type: 'longtask', buffered: true })
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (/\.(m?js|tsx?)(\?|$)/.test(e.name)) probe.chunks++ }).observe({ type: 'resource', buffered: false })
  } catch { /* not supported */ }
  const watch = () => new MutationObserver(() => { probe.lastMutation = performance.now() })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
  if (document.documentElement) watch()
}

/** Click a rail link and wait until the screen is quiet; returns what the switch cost. */
async function timeSwitch(page, href) {
  await page.evaluate((h) => {
    const p = window.__switchProbe
    p.byName = {}; p.byRegion = {}; p.mark = { rendered: p.rendered, reads: p.reads, lists: p.lists, commits: p.commits, chunks: p.chunks, tasks: p.longTasks.length }
    const link = document.querySelector(`[data-ltm-nav-region="rail"] a[href="${h}"]`)
    p.clickAt = performance.now()
    p.firstFrame = null
    requestAnimationFrame(() => { requestAnimationFrame(() => { p.firstFrame = performance.now() }) })
    link.click()
  }, href)
  const started = Date.now()
  for (;;) {
    await page.waitForTimeout(100)
    const quiet = await page.evaluate((q) => {
      const p = window.__switchProbe
      const lastTask = p.longTasks.at(-1)
      const busyUntil = Math.max(p.lastMutation, lastTask ? lastTask[0] + lastTask[1] : 0)
      return p.firstFrame !== null && performance.now() - busyUntil > q
    }, QUIET_MS)
    if (quiet || Date.now() - started > LIMIT_MS) break
  }
  return page.evaluate(() => {
    const p = window.__switchProbe
    const tasks = p.longTasks.slice(p.mark.tasks).filter(([s]) => s >= p.clickAt)
    const lastTask = tasks.at(-1)
    const settled = Math.max(p.lastMutation, lastTask ? lastTask[0] + lastTask[1] : 0) - p.clickAt
    return {
      firstFrame: Math.round(p.firstFrame - p.clickAt),
      settled: Math.round(Math.max(settled, p.firstFrame - p.clickAt)),
      longest: Math.round(Math.max(0, ...tasks.map(([, d]) => d))),
      blocked: Math.round(tasks.reduce((sum, [, d]) => sum + d, 0)),
      rendered: p.rendered - p.mark.rendered,
      where: Object.entries(p.byRegion).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}:${c}`).join(' '),
      top: Object.entries(p.byName).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) => `${n}:${c}`).join(' '),
      reads: p.reads - p.mark.reads,
      lists: p.lists - p.mark.lists,
      commits: p.commits - p.mark.commits,
      chunks: p.chunks - p.mark.chunks,
    }
  })
}

export async function benchSwitches(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, vault: opts.vault === 'small' ? 'big' : opts.vault, initScript: installSwitchProbe, realClock: true })
  try {
    // Every rail place shown, F9 and Tools included (a fresh profile hides them).
    await page.evaluate(() => window.localStorage.setItem('ltm-nav-rail-prefs', JSON.stringify({ order: [], hidden: [], homePosition: 'bottom', seedVersion: 99 })))
    await page.goto(`${base}/`)
    await page.waitForSelector('[data-ltm-nav-region="rail"] a[href]', { timeout: 30000 })
    await page.waitForTimeout(opts.wait * 1000)
    const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-ltm-nav-region="rail"] a[href]')].map((a) => a.getAttribute('href')))])
    const wanted = opts.pages.filter((p) => p !== '' && p !== 'thinking-space' && p !== 'settings')
    const places = wanted.length ? hrefs.filter((h) => wanted.some((w) => h.includes(w))) : hrefs
    console.log(`places: ${places.join(' ')}`)
    const rows = []
    for (const round of ['first', 'return']) {
      for (const href of places) {
        const r = await timeSwitch(page, href)
        rows.push({ round, href, ...r })
        if (round === 'first' && opts.shots) await page.screenshot({ path: `${opts.shots}/${href.replace(/[^a-z0-9]+/gi, '_')}.png` })
      }
    }
    const cols = ['firstFrame', 'settled', 'longest', 'blocked', 'rendered', 'reads', 'lists', 'commits', 'chunks']
    console.log(`\n${'round'.padEnd(7)}${'place'.padEnd(36)}${cols.map((c) => c.padStart(11)).join('')}`)
    for (const row of rows) console.log(`${row.round.padEnd(7)}${row.href.replace(/^\/thinking-space/, '').padEnd(36)}${cols.map((c) => String(row[c]).padStart(11)).join('')}`)
    for (const row of rows) console.log(`  ${row.round} ${row.href.replace(/^\/thinking-space/, '') || '/'}: ${row.where} | ${row.top}`)
    if (opts.out) {
      const { writeFileSync } = await import('node:fs')
      writeFileSync(opts.out, JSON.stringify(rows, null, 2))
      console.log(`\nrows: ${opts.out}`)
    }
    reportErrors()
  } finally {
    await close()
  }
}
