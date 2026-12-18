// A long session without a person: the same round of ordinary use, over and over, in one page that
// is never reloaded, with memory measured after a garbage collection at the end of every round.
// What a leak looks like is a number that keeps climbing round after round; what a cache looks
// like is a number that climbs and then stays.
//
//   npm run look -- soak [--minutes N] [--census] [--url URL]   (default 3 minutes; the plan's long run is 30)
//   --census also counts the heap's objects at round 3 and at the end and lists what grew most.
//
// It fails (exit 1) when, over the second half of the run, the heap grows more than 0.5 MB a round
// or the page keeps more than 200 more elements or 50 more listeners a round.

/* global document, history, PopStateEvent, window, requestAnimationFrame, getComputedStyle -- used inside page.evaluate */

const HEAP_MB_PER_ROUND = 0.5
const NODES_PER_ROUND = 200
const LISTENERS_PER_ROUND = 50

/** Move inside the app the way a click on a link does: no reload, so nothing is freed for us. */
function go(page, route) {
  return page.evaluate((route) => {
    history.pushState({}, '', `/thinking-space/${route}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, route)
}

async function click(page, label) {
  const button = page.getByRole('button', { name: label, exact: true })
  await ((await button.count()) ? button : page.getByText(label, { exact: true })).first().click({ timeout: 5000 })
  await page.waitForTimeout(400)
}

function scrollList(page, label) {
  return page.evaluate(async (label) => {
    const row = [...document.querySelectorAll('*')].find((el) => el.childElementCount === 0 && el.textContent?.trim() === label)
    let box = row?.parentElement
    while (box && !(box.scrollHeight > box.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    if (!box) return
    for (let i = 0; i <= 20; i++) {
      box.scrollTop = (box.scrollHeight - box.clientHeight) * (i / 20)
      await new Promise((r) => requestAnimationFrame(r))
    }
    box.scrollTop = 0
  }, label)
}

/** One round of ordinary use. A step that cannot be done is counted, not fatal. */
async function round(page, misses) {
  const steps = [
    async () => { await go(page, 'thinking-space'); await page.waitForTimeout(600) },
    async () => { await click(page, 'Every shape.md') },
    async () => { await click(page, 'Edit file'); await page.keyboard.press('Escape'); await page.waitForTimeout(300) },
    async () => { await click(page, 'Garden plan.md') },
    async () => { await click(page, 'README.md') },
    async () => { await click(page, 'Big folders'); await click(page, 'List of 2000'); await scrollList(page, 'List of 2000'); await click(page, 'List of 2000'); await click(page, 'Big folders') },
    async () => { await go(page, 'thinking-organizer'); await page.waitForTimeout(600) },
    async () => { await go(page, 'reading'); await page.waitForTimeout(600) },
    async () => { await go(page, 'settings'); await page.waitForTimeout(400); await click(page, 'Explorer'); await click(page, 'Scheduler') },
    async () => { await go(page, ''); await page.waitForTimeout(600) },
  ]
  for (const [i, step] of steps.entries()) {
    try { await step() } catch { misses[i] = (misses[i] ?? 0) + 1 }
  }
}

async function measure(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]))
  return { heap: m.JSHeapUsedSize / 1e6, nodes: m.Nodes, listeners: m.JSEventListeners, documents: m.Documents }
}


/** Count the heap's objects by kind and name (a heap snapshot, summed), to say what grew. */
async function census(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  let json = ''
  const onChunk = ({ chunk }) => { json += chunk }
  cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk)
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk)
  const snap = JSON.parse(json)
  json = ''
  const fields = snap.snapshot.meta.node_fields
  const types = snap.snapshot.meta.node_types[0]
  const width = fields.length
  const [iType, iName, iSize] = ['type', 'name', 'self_size'].map((f) => fields.indexOf(f))
  const out = new Map()
  for (let i = 0; i < snap.nodes.length; i += width) {
    const type = types[snap.nodes[i + iType]]
    if (type === 'hidden' || type === 'synthetic') continue
    const key = `${type}: ${String(snap.strings[snap.nodes[i + iName]]).slice(0, 60)}`
    const row = out.get(key) ?? { count: 0, bytes: 0 }
    row.count++
    row.bytes += snap.nodes[i + iSize]
    out.set(key, row)
  }
  return out
}

function grewMost(before, after, top = 12) {
  return [...after.entries()]
    .map(([key, a]) => { const b = before.get(key) ?? { count: 0, bytes: 0 }; return { key, count: a.count - b.count, kb: (a.bytes - b.bytes) / 1024 } })
    .sort((x, y) => y.kb - x.kb)
    .slice(0, top)
}

/** Least-squares slope of ys over their index: the growth per round. */
function slope(ys) {
  const n = ys.length
  if (n < 2) return 0
  const mx = (n - 1) / 2
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  ys.forEach((y, x) => { num += (x - mx) * (y - my); den += (x - mx) ** 2 })
  return num / den
}

export async function soak(opts, { openSession }) {
  const minutes = opts.minutes ?? 3
  const { page, base, close, reportErrors } = await openSession({ ...opts, vault: 'big' })
  try {
    await page.goto(`${base}/thinking-space`)
    await page.waitForTimeout(opts.wait * 1000)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const misses = {}
    const rows = []
    const until = Date.now() + minutes * 60_000
    console.log('round   heap MB   elements   listeners   documents')
    let early = null
    while (Date.now() < until) {
      await round(page, misses)
      if (opts.census && rows.length === 2) early = await census(cdp)
      const m = await measure(cdp)
      rows.push(m)
      console.log(`${String(rows.length).padStart(5)}   ${m.heap.toFixed(1).padStart(7)}   ${String(m.nodes).padStart(8)}   ${String(m.listeners).padStart(9)}   ${String(m.documents).padStart(9)}`)
    }
    const half = rows.slice(Math.floor(rows.length / 2))
    const growth = {
      heap: slope(half.map((r) => r.heap)),
      nodes: slope(half.map((r) => r.nodes)),
      listeners: slope(half.map((r) => r.listeners)),
    }
    console.log(`\nper round over the second half: heap ${growth.heap.toFixed(2)} MB, elements ${growth.nodes.toFixed(0)}, listeners ${growth.listeners.toFixed(0)}`)
    if (early) {
      console.log('\ngrew most since round 3 (kind: name, objects, KB):')
      for (const g of grewMost(early, await census(cdp))) console.log(`  ${g.key}  ${g.count > 0 ? '+' : ''}${g.count}  ${g.kb > 0 ? '+' : ''}${g.kb.toFixed(0)}`)
    }
    if (Object.keys(misses).length) console.log(`steps that could not be done (step: times): ${JSON.stringify(misses)}`)
    const leaking = rows.length >= 4 && (growth.heap > HEAP_MB_PER_ROUND || growth.nodes > NODES_PER_ROUND || growth.listeners > LISTENERS_PER_ROUND)
    console.log(rows.length < 4 ? 'too few rounds to judge; run longer' : leaking ? 'GROWING: memory climbs round after round' : 'steady: nothing climbs round after round')
    if (leaking) process.exitCode = 1
    reportErrors()
  } finally {
    await close()
  }
}
