// The AI activity page on long ranges: `npm run look -- activity --add-files FIXTURE.json`.
// It runs on the real clock (a fixed one also stands in for performance.now and keeps running
// across reloads), so make the fixture on the day it is used. Made-up sessions, never real ones:
//   node scripts/look/aiActivityFixture.mjs --out /tmp/aia.json
// For each range it times and counts: the first draw of the page on that range, switching to it
// from the range menu, twenty hover moves across the trend and across the heatmap, and opening a
// day's table (--stills DIR takes pictures instead, see stills()). Then Home's canvas with the AI activity card in view: frames while panning and
// zooming. Counts (components drawn, per section; DOM nodes per section; long tasks) are what to
// compare between runs; times on a busy machine move about.

/* global window, document, performance, requestAnimationFrame */
import { installSwitchProbe } from './switchBench.mjs'

const RANGES = [['30d', '30d'], ['90d', '90d'], ['180d', '6m'], ['365d', '1y'], ['all', 'all']]
const LIMIT_MS = 30000

/** Run `act` in the page and wait until nothing has changed for `quietMs`; returns what it cost. */
async function measure(page, act, quietMs = 800) {
  await page.evaluate(() => {
    const p = window.__switchProbe
    p.byName = {}; p.byRegion = {}; p.roots = {}; p.why = []
    p.mark = { rendered: p.rendered, commits: p.commits, tasks: p.longTasks.length, reads: p.reads, lists: p.lists }
    p.clickAt = performance.now()
  })
  await act()
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const started = Date.now()
  for (;;) {
    const quiet = await page.evaluate((q) => {
      const p = window.__switchProbe
      const lastTask = p.longTasks.at(-1)
      return performance.now() - Math.max(p.lastMutation, lastTask ? lastTask[0] + lastTask[1] : 0) > q
    }, quietMs)
    if (quiet || Date.now() - started > LIMIT_MS) break
    await page.waitForTimeout(50)
  }
  return page.evaluate((q) => {
    const p = window.__switchProbe
    // A page load starts a fresh probe: then everything since the navigation counts.
    if (!p.mark) { p.mark = { rendered: 0, commits: 0, tasks: 0, reads: 0, lists: 0 }; p.clickAt = 0 }
    const tasks = p.longTasks.slice(p.mark.tasks).filter(([s]) => s >= p.clickAt)
    const lastTask = tasks.at(-1)
    return {
      settled: Math.round(Math.max(0, Math.min(performance.now() - q, Math.max(p.lastMutation, lastTask ? lastTask[0] + lastTask[1] : 0)) - p.clickAt)),
      longest: Math.round(Math.max(0, ...tasks.map(([, d]) => d))),
      blocked: Math.round(tasks.reduce((sum, [, d]) => sum + d, 0)),
      rendered: p.rendered - p.mark.rendered,
      commits: p.commits - p.mark.commits,
      reads: p.reads - p.mark.reads,
      lists: p.lists - p.mark.lists,
      sections: Object.entries(p.byRegion).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}:${c}`).join(' '),
      roots: Object.entries(p.roots).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => `${n}:${c}`).join(' '),
      why: p.why.slice(0, 12).join(' | '),
      top: Object.entries(p.byName).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => `${n}:${c}`).join(' '),
    }
  }, quietMs)
}

/** DOM elements under each of the page's sections, by heading. */
const domSizes = (page) => page.evaluate(() => {
  const out = { page: document.querySelectorAll('[data-ltm-ai-activity-panel] *').length }
  for (const button of document.querySelectorAll('[data-ltm-ai-activity-panel] button[aria-expanded]')) {
    const section = button.parentElement?.parentElement
    const title = button.textContent.trim().slice(0, 12) || '?'
    if (section && section.children.length === 2) out[/^\d/.test(title) ? 'Days' : title] = section.querySelectorAll('*').length
  }
  return out
})

/** The page has its sessions: day cells are drawn and the heading's loading mark is gone. */
async function loaded(page) {
  await page.waitForSelector('[data-ltm-ai-activity-heatmap] [data-date]', { timeout: 120000 })
  await page.waitForFunction(() => !document.querySelector('[data-ltm-ai-activity-panel][data-ltm-ai-activity-loading]'), null, { timeout: 120000 })
}

async function pickRange(page, label) {
  await page.locator('[data-ltm-ai-activity-panel] button[title^="Range"]').first().click()
  await page.locator(`[role="menu"] [role="menuitemradio"]`, { hasText: new RegExp(`^${label}$`) }).first().click()
}

/** Twenty moves across a section's box, each waited out; returns their sum. */
async function hoverAcross(page, selector) {
  const target = page.locator(selector).first()
  if (!(await target.count())) return null
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  const found = await target.boundingBox()
  if (!found) return null
  // Only the part on screen: a section taller than the window is hovered where it shows.
  const top = Math.max(0, found.y)
  const box = { x: found.x, y: top, width: found.width, height: Math.min(found.y + found.height, 900) - top }
  const total = { settled: 0, longest: 0, blocked: 0, rendered: 0, commits: 0, top: '' }
  const names = {}
  for (let i = 0; i < 20; i++) {
    const x = box.x + 8 + ((box.width - 16) * i) / 19
    const y = box.y + Math.min(box.height - 4, 20 + ((box.height - 40) * ((i * 7) % 20)) / 19)
    const r = await measure(page, () => page.mouse.move(x, y), 150)
    for (const k of ['settled', 'blocked', 'rendered', 'commits']) total[k] += r[k]
    total.longest = Math.max(total.longest, r.longest)
    for (const pair of r.top.split(' ').filter(Boolean)) { const [n, c] = pair.split(':'); names[n] = (names[n] || 0) + Number(c) }
  }
  total.top = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `${n}:${c}`).join(' ')
  await page.mouse.move(2, 2)
  return total
}

/** Frames while the canvas is panned and zoomed with the AI activity card in view. */
async function canvasFrames(page, zoom) {
  await page.evaluate(() => {
    const p = window.__switchProbe
    p.frames = []
    p.framing = true
    let last = performance.now()
    const tick = () => { const now = performance.now(); p.frames.push(now - last); last = now; if (p.framing) requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  const r = await measure(page, async () => {
    await page.mouse.move(700, 450)
    for (let i = 0; i < 40; i++) {
      if (zoom) { await page.keyboard.down('Control'); await page.mouse.wheel(0, i < 20 ? -40 : 40); await page.keyboard.up('Control') }
      else await page.mouse.wheel(i % 2 ? 30 : -30, i < 20 ? 40 : -40)
      await page.waitForTimeout(16)
    }
  }, 400)
  const frames = await page.evaluate(() => { const p = window.__switchProbe; p.framing = false; return p.frames })
  const sorted = [...frames].sort((a, b) => a - b)
  return { ...r, frames: frames.length, slowFrames: frames.filter((f) => f > 34).length, p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0) }
}

/** --profile RANGE: where the first draw on that range spends its time, by function. */
async function startProfile(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
  await cdp.send('Profiler.start')
  return cdp
}

async function stopProfile(cdp, label) {
  const { profile } = await cdp.send('Profiler.stop')
  const self = new Map()
  const byId = new Map(profile.nodes.map((n) => [n.id, n]))
  profile.samples.forEach((id, i) => {
    const n = byId.get(id)
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber}`
    self.set(k, (self.get(k) || 0) + (profile.timeDeltas[i] || 0) / 1000)
  })
  console.log(`profile ${label}:\n  ${[...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${v.toFixed(0)}ms ${k}`).join('\n  ')}`)
}

/**
 * --stills DIR: no timing; on the look tool's fixed clock (09:00, 2026-12-18), every section of the
 * page on every range, and the canvas card, each as its own picture, for `npm run look -- compare`.
 * The fixture must end at that time: aiActivityFixture.mjs --end 2026-12-18T09:00:00.
 */
async function stills(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts })
  const { mkdirSync } = await import('node:fs')
  mkdirSync(opts.stills, { recursive: true })
  try {
    for (const [id] of RANGES) {
      await page.evaluate((v) => window.localStorage.setItem('thinkspc.aiActivity.preset.v1', v), id)
      await page.goto(`${base}/ai-activity`)
      await loaded(page)
      await page.waitForTimeout(1500)
      const sections = page.locator('[data-ltm-ai-activity-panel] button[aria-expanded]')
      const count = await sections.count()
      for (let i = 0; i < count; i++) {
        const section = sections.nth(i).locator('xpath=../..')
        await section.scrollIntoViewIfNeeded()
        await page.waitForTimeout(700)
        await section.screenshot({ path: `${opts.stills}/${id}-section${i}.png` })
      }
      const day = page.locator('[data-ltm-ai-activity-heatmap] [data-date]').nth(3)
      await day.click()
      await page.waitForTimeout(1200)
      await page.locator('[data-ltm-ai-activity-panel]').screenshot({ path: `${opts.stills}/${id}-day-open.png` })
    }
    await page.evaluate(() => { window.localStorage.setItem('ltm-home-page-choice', 'canvas'); window.localStorage.setItem('thinkspc.aiActivity.preset.v1', 'all') })
    await page.goto(`${base}/`)
    await loaded(page)
    await page.waitForTimeout(2000)
    await page.screenshot({ path: `${opts.stills}/canvas.png` })
    console.log(`stills: ${opts.stills}`)
    reportErrors()
  } finally {
    await close()
  }
}

export async function benchAiActivity(opts, { openSession }) {
  if (opts.stills) return stills(opts, { openSession })
  const { page, base, close, reportErrors } = await openSession({ ...opts, initScript: installSwitchProbe, realClock: true })
  const rows = []
  const put = (range, step, r) => { rows.push({ range, step, ...r }); console.log(`${range.padEnd(5)} ${step.padEnd(14)} settled ${String(r.settled).padStart(6)}  longest ${String(r.longest).padStart(5)}  blocked ${String(r.blocked).padStart(6)}  drawn ${String(r.rendered).padStart(6)}  reads ${r.reads ?? '-'}/${r.lists ?? '-'}${r.loaded !== undefined ? `  loaded ${r.loaded}` : ''}${r.frames !== undefined ? `  frames ${r.frames} slow ${r.slowFrames} p95 ${r.p95}` : ''}  | ${r.sections ?? ''} | ${r.top}${opts.roots && r.roots ? `\n      roots ${r.roots}${r.why ? `\n      why ${r.why}` : ''}` : ''}`) }
  try {
    const pageUrl = `${base}/ai-activity`
    // --throttle N: the CPU N times slower, for a slower Mac or a phone.
    if (opts.throttle) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
    if (opts.why) await page.addInitScript((n) => { window.__switchProbeWhy = n }, opts.why)
    const only = opts.pages.filter((p) => RANGES.some(([id]) => id === p))
    const canvasOnly = opts.pages.includes('canvas') && only.length === 0
    const ranges = canvasOnly ? [] : only.length ? only.map((id) => RANGES.find(([r]) => r === id)) : RANGES
    for (const [id] of ranges) {
      // First draw: a fresh page load on this range, timed from the navigation.
      await page.evaluate((v) => window.localStorage.setItem('thinkspc.aiActivity.preset.v1', v), id)
      const cdp = opts.profile === id ? await startProfile(page) : null
      let wall = 0
      const first = await measure(page, async () => {
        const at = Date.now()
        await page.goto(pageUrl)
        await loaded(page)
        wall = Date.now() - at
      }, 1500)
      first.loaded = wall
      if (cdp) await stopProfile(cdp, `first draw ${id}`)
      put(id, 'first draw', first)
      rows.at(-1).dom = await domSizes(page)
      console.log(`      dom ${JSON.stringify(rows.at(-1).dom)}`)
      if (opts.shots) await page.screenshot({ path: `${opts.shots}/page-${id}.png`, fullPage: true })
    }
    // Range switches, each from the one before, on one loaded page.
    if (!canvasOnly) await page.evaluate(() => window.localStorage.setItem('thinkspc.aiActivity.preset.v1', '7d'))
    if (!canvasOnly) {
      await page.goto(pageUrl)
      await loaded(page)
      await page.waitForTimeout(2000)
    }
    if (opts.firstOnly) { reportErrors(); return }
    for (const [id, label] of ranges) {
      const cdp = opts.profile === `switch-${id}` ? await startProfile(page) : null
      put(id, 'range switch', await measure(page, () => pickRange(page, label), 1000))
      if (cdp) await stopProfile(cdp, `range switch ${id}`)
      const trend = await hoverAcross(page, '[data-ltm-ai-activity-trend]')
      if (trend) put(id, 'hover trend', trend)
      const heat = await hoverAcross(page, '[data-ltm-ai-activity-heatmap]')
      if (heat) put(id, 'hover heatmap', heat)
      const day = page.locator('[data-ltm-ai-activity-heatmap] [data-date]').nth(3)
      if (await day.count()) {
        put(id, 'open day', await measure(page, () => day.click(), 800))
        put(id, 'close day', await measure(page, () => day.click(), 800))
      }
    }
    // Home's canvas, the card on the long range.
    await page.evaluate(() => { window.localStorage.setItem('ltm-home-page-choice', 'canvas'); window.localStorage.setItem('thinkspc.aiActivity.preset.v1', 'all') })
    put('all', 'canvas open', await measure(page, async () => {
      await page.goto(`${base}/`)
      await loaded(page)
    }, 1500))
    await page.waitForTimeout(1000)
    if (opts.shots) await page.screenshot({ path: `${opts.shots}/canvas.png` })
    put('all', 'canvas pan', await canvasFrames(page, false))
    put('all', 'canvas zoom', await canvasFrames(page, true))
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
