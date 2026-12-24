// Times every switch between the rail's places on the made-up vault: `npm run look -- switch [--throttle 4]`.
// Each place is visited twice round (first visit, then return visit). For each switch it reports
// the time from the click to the first frame the browser could draw, the time until the screen
// stopped changing (settled), the longest task that blocked the page, and the work done: files
// read, folders listed, React commits and code chunks fetched. The counts are what to compare
// between runs; times on a busy machine move about.
// `-- switch "tab/x@Label@Label"` also times each step inside that place, on the visit and on the return.

/* global window, document, performance, requestAnimationFrame, PerformanceObserver, MutationObserver, FileSystemFileHandle, FileSystemDirectoryHandle, PopStateEvent */

import { routeSteps, takeStep } from './steps.mjs'

const QUIET_MS = 1500
const LIMIT_MS = 20000

/** Counters installed in the page before any app code runs. */
export function installSwitchProbe() {
  const probe = { rendered: 0, byName: {}, byRegion: {}, hiddenNames: {}, regionNames: {}, roots: {}, why: [], reads: 0, lists: 0, commits: 0, longTasks: [], lastMutation: 0, chunks: 0 }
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
      // Components that ran this commit, found as React DevTools does: from the root, compare each
      // fiber with its previous version and go down only where the children were re-created (a
      // subtree that bailed out keeps the same child pointer). A fiber ran if it is new or carries
      // React's PerformedWork flag (reset whenever a fiber is cloned without running).
      const stack = [[root.current, root.current.alternate, 'shell', false]]
      while (stack.length) {
        const [f, prev, at, parentRan] = stack.pop()
        let ran = parentRan
        let region = at
        // A page's own sections (the AI activity page's PanelSection) count under their heading.
        if (f.tag === 0 && f.type && f.type.name === 'PanelSection' && f.memoizedProps) region = typeof f.memoizedProps.title === 'string' ? f.memoizedProps.title : 'Days'
        if (f.tag === 5 && f.memoizedProps) {
          const pr = f.memoizedProps
          if (pr['aria-hidden'] === true && at === 'main') region = 'hidden'
          else if (pr['data-ltm-nav-region']) region = String(pr['data-ltm-nav-region'])
          else if (typeof pr.className === 'string' && pr.className.includes('ltm-app-main')) region = 'main'
        }
        if ((f.tag === 0 || f.tag === 1 || f.tag === 11 || f.tag === 15) && (prev === null || (f.flags & 1))) {
          probe.rendered++
          probe.byRegion[region] = (probe.byRegion[region] || 0) + 1
          const t = f.type
          const name = (t && (t.displayName || t.name || (t.render && (t.render.displayName || t.render.name)))) || 'anon'
          probe.byName[name] = (probe.byName[name] || 0) + 1
          probe.regionNames[`${region}/${name}`] = (probe.regionNames[`${region}/${name}`] || 0) + 1
          if (region === 'hidden' && prev !== null) probe.hiddenNames[name] = (probe.hiddenNames[name] || 0) + 1
          // Where a redraw started: a component that ran under one that did not.
          if (!parentRan && prev !== null) {
            probe.roots[`${region}/${name}`] = (probe.roots[`${region}/${name}`] || 0) + 1
            if (window.__switchProbeWhy && window.__switchProbeWhy.split(",").includes(name)) {
              const changed = []
              for (let a = f.memoizedState, b = prev.memoizedState, i = 0; a && b; a = a.next, b = b.next, i++) if (a.memoizedState !== b.memoizedState) { const v = a.memoizedState; changed.push(`${i}=${v === null ? 'null' : Array.isArray(v) ? 'deps[' + (v[1] ? v[1].length : '') + ']' : typeof v === 'object' ? Object.keys(v).slice(0, 4).join('/') : typeof v === 'function' ? 'fn' : String(v).slice(0, 20)}`) }
              for (let d = f.dependencies && f.dependencies.firstContext, e = prev.dependencies && prev.dependencies.firstContext; d && e; d = d.next, e = e.next) {
                if (d.memoizedValue !== e.memoizedValue) { const v = d.memoizedValue; changed.push(`ctx:${d.context.displayName || (v && typeof v === 'object' ? Object.keys(v).slice(0, 4).join('/') : String(v))}`) }
              }
              probe.why.push(`${name}:${changed.join(",")}`)
            }
          }
          ran = true
        } else if (f.tag === 0 || f.tag === 1 || f.tag === 11 || f.tag === 15) ran = false
        if (prev && f.child === prev.child) continue
        for (let c = f.child; c; c = c.sibling) stack.push([c, prev ? c.alternate : null, region, ran])
      }
    },
  }
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) probe.longTasks.push([e.startTime, e.duration]) }).observe({ type: 'longtask', buffered: true })
    new PerformanceObserver((list) => { for (const e of list.getEntries()) { probe.lastMutation = Math.max(probe.lastMutation, e.responseEnd); if (/\.(m?js|tsx?)(\?|$)/.test(e.name)) probe.chunks++ } }).observe({ type: 'resource', buffered: false })
  } catch { /* not supported */ }
  const watch = () => new MutationObserver(() => { probe.lastMutation = performance.now() })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
  if (document.documentElement) watch()
}

/** Click a rail link, or take one step inside the place, and wait until the screen is quiet; returns what it cost. */
async function timeSwitch(page, href, step) {
  await page.evaluate(({ h, step }) => {
    const p = window.__switchProbe
    p.byName = {}; p.byRegion = {}; p.hiddenNames = {}; p.regionNames = {}; p.roots = {}; p.why = []; p.mark = { rendered: p.rendered, reads: p.reads, lists: p.lists, commits: p.commits, chunks: p.chunks, tasks: p.longTasks.length }
    // The link of a tab that stays loaded leads to where it was left: its address and a `?…`.
    const rail = '[data-ltm-nav-region="rail"] a'
    const link = document.querySelector(`${rail}[href="${h}"]`) ?? document.querySelector(`${rail}[href^="${h}?"]`)
    p.firstFrame = null
    const start = () => { p.clickAt = performance.now(); requestAnimationFrame(() => { requestAnimationFrame(() => { p.firstFrame = performance.now() }) }) }
    if (step) return window.addEventListener(step.startsWith('type:') ? 'keydown' : 'click', start, { capture: true, once: true }) // the runner looks for the label first: not the app's time
    start()
    // At phone size there is no rail: go by address, as the drawer's links do.
    if (link) link.click()
    else { window.history.pushState({}, '', h); window.dispatchEvent(new PopStateEvent('popstate')) }
  }, { h: href, step })
  if (step) await takeStep(page, step)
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
      why: p.why.join(' | '),
      roots: Object.entries(p.roots).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([n, c]) => `${n}:${c}`).join(' '),
      // What was drawn outside the page itself, which a switch should leave alone (switching-places.md).
      around: Object.entries(p.regionNames).filter(([n]) => n.startsWith('rail/') || n.startsWith('shell/')).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([n, c]) => `${n}:${c}`).join(' '),
      hiddenTop: Object.entries(p.hiddenNames).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, c]) => `${n}:${c}`).join(' '),
      top: Object.entries(p.byName).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([n, c]) => `${n}:${c}`).join(' '),
      reads: p.reads - p.mark.reads,
      lists: p.lists - p.mark.lists,
      commits: p.commits - p.mark.commits,
      chunks: p.chunks - p.mark.chunks,
      kept: [...document.querySelectorAll('[data-ltm-kept-place]')].map((el) => el.getAttribute('data-ltm-kept-place')).join(' '),
    }
  })
}

export async function benchSwitches(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, vault: opts.vault === 'small' ? 'big' : opts.vault, initScript: installSwitchProbe, realClock: true })
  try {
    // Every rail place shown, F9 and Tools included (a fresh profile hides them).
    await page.evaluate(() => window.localStorage.setItem('ltm-nav-rail-prefs', JSON.stringify({ order: [], hidden: [], homePosition: 'bottom', seedVersion: 99 })))
    await page.goto(`${base}/`)
    if (!opts.phone) await page.waitForSelector('[data-ltm-nav-region="rail"] a[href]', { timeout: 30000 })
    await page.waitForTimeout(opts.wait * 1000)
    if (opts.why) await page.evaluate((n) => { window.__switchProbeWhy = n }, opts.why)
    const railHrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-ltm-nav-region="rail"] a[href]')].map((a) => a.getAttribute('href')))])
    const root = new URL(base).pathname
    const hrefs = railHrefs.length ? railHrefs : ['thinking-space', 'webull', 'thinking-organizer', 'reading', 'si-research', 'vault-graph', 'settings', ''].map((p) => `${root}/${p}`)
    const asked = opts.pages.map(routeSteps)
    const wanted = asked.map((p) => p.path).filter((p) => p !== '' && p !== 'thinking-space' && p !== 'settings')
    const places = wanted.length ? hrefs.filter((h) => wanted.some((w) => h.includes(w))) : hrefs
    console.log(`places: ${places.join(' ')}`)
    const slow = await page.context().newCDPSession(page)
    if (opts.throttle) await slow.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
    const rows = []
    for (const round of ['first', 'return']) {
      for (const href of places) {
        const profiling = opts.profile && round === 'return' && href.endsWith(opts.profile)
        let cdp = null
        if (profiling) { cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.start') }
        const r = await timeSwitch(page, href)
        if (cdp) {
          const { profile } = await cdp.send('Profiler.stop')
          const self = new Map()
          const byId = new Map(profile.nodes.map((n) => [n.id, n]))
          const dt = profile.timeDeltas
          profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0) / 1000) })
          console.log(`profile ${href}:\n  ${[...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(0)}ms ${k}`).join('\n  ')}`)
        }
        rows.push({ round, href, ...r })
        if (opts.shots) await page.screenshot({ path: `${opts.shots}/${round}${href.replace(/[^a-z0-9]+/gi, '_')}.png` })
        for (const step of asked.find((p) => p.steps.length && href.includes(p.path))?.steps ?? []) {
          rows.push({ round, href: `  ${step}`, ...await timeSwitch(page, href, step) })
          if (opts.shots) await page.screenshot({ path: `${opts.shots}/${round}${`${href}_${step}`.replace(/[^a-z0-9]+/gi, '_')}.png` })
        }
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
