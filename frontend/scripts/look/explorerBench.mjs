// Times the file list (Thinking Space's explorer) on the big made-up vault: opening a folder of
// 500, 2,000 and 5,000 notes, scrolling through it, and what it leaves on the page. The numbers a
// change to the explorer is judged by (docs/workflows/verify-a-change.md).
//
//   npm run look -- explorer [--phone] [--url URL] [--out DIR] [--throttle 4]   (four times slower, as an old computer is)
//
// With --out it also saves pictures of the 5,000 folder (top, middle, a note picked in the middle),
// so `npm run look -- compare` can show a change to the explorer moved no pixel.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/* global document, requestAnimationFrame, performance, getComputedStyle -- used inside page.evaluate */

const SIZES = [500, 2000, 5000]
/** A quick flick: 120 frames of it are the whole list of 500, and as far into a longer one. */
const STEP_PX = 120

async function heapMb(cdp) {
  await cdp.send('HeapProfiler.collectGarbage')
  const { usedSize } = await cdp.send('Runtime.getHeapUsage')
  return Math.round(usedSize / 1e6)
}

/** Click a folder row and wait until the page stops growing; ms from click to the last change. */
function openFolder(page, label) {
  return page.evaluate(async (label) => {
    const row = [...document.querySelectorAll('button, [role="treeitem"], div, span')]
      .find((el) => el.childElementCount === 0 && el.textContent?.trim() === label)
    if (!row) throw new Error(`No row named "${label}" in the file list`)
    const count = () => document.getElementsByTagName('*').length
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()))
    let last = count()
    const t0 = performance.now()
    let changedAt = t0
    row.click()
    for (let quiet = 0, i = 0; quiet < 60 && i < 3000; i++) {
      await frame()
      const now = count()
      if (now !== last) { last = now; changedAt = performance.now(); quiet = 0 } else quiet++
    }
    return { ms: Math.round(changedAt - t0), nodes: last }
  }, label)
}

/** Scroll the file list the same way down whatever its length, STEP_PX a frame; frame times while it moves. */
function scrollThrough(page, label) {
  return page.evaluate(async ({ label, STEP_PX }) => {
    const row = [...document.querySelectorAll('*')].find((el) => el.childElementCount === 0 && el.textContent?.trim() === label)
    let box = row?.parentElement
    while (box && !(box.scrollHeight > box.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    if (!box) return null
    const frame = () => new Promise((r) => requestAnimationFrame(r))
    const steps = 120
    const times = []
    let prev = await frame()
    for (let i = 1; i <= steps; i++) {
      box.scrollTop = i * STEP_PX
      const t = await frame()
      times.push(t - prev)
      prev = t
    }
    box.scrollTop = 0
    times.sort((a, b) => a - b)
    const p = (q) => Math.round(times[Math.min(times.length - 1, Math.floor(q * times.length))])
    return { median: p(0.5), p95: p(0.95), worst: Math.round(times.at(-1)), slow: times.filter((t) => t > 50).length, steps }
  }, { label, STEP_PX })
}


/** Scroll the list holding `label` to a fraction of its height; returns false with no list. */
function scrollTo(page, label, fraction) {
  return page.evaluate(async ({ label, fraction }) => {
    const row = [...document.querySelectorAll('*')].find((el) => el.childElementCount === 0 && el.textContent?.trim() === label)
    let box = row?.parentElement
    while (box && !(box.scrollHeight > box.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement
    if (!box) return false
    box.scrollTop = Math.round((box.scrollHeight - box.clientHeight) * fraction)
    for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r))
    return true
  }, { label, fraction })
}

async function pictures(page, out) {
  const shot = async (name) => {
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled', caret: 'hide' })
    console.log(`  ${name}.png`)
  }
  mkdirSync(out, { recursive: true })
  await shot('explorer-5000-top')
  await scrollTo(page, 'List of 5000', 0.5)
  await shot('explorer-5000-middle')
  await page.getByText('Note 2500', { exact: false }).first().click()
  await shot('explorer-5000-picked')
  await scrollTo(page, 'List of 5000', 0)
  await scrollTo(page, 'List of 5000', 0.5)
  await shot('explorer-5000-picked-back')
}

export async function benchExplorer(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, vault: 'big' })
  try {
    const cdp = await page.context().newCDPSession(page)
    await page.goto(`${base}/thinking-space`)
    await page.waitForTimeout(opts.wait * 1000)
    if (opts.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
    await openFolder(page, 'Big folders')
    const baseNodes = await page.evaluate(() => document.getElementsByTagName('*').length)
    const baseHeap = await heapMb(cdp)
    console.log(`file list with "Big folders" open: ${baseNodes} page elements, ${baseHeap} MB heap`)
    console.log('folder        open ms   elements   heap MB   scroll frame ms (median / p95 / worst, frames over 50 ms)')
    for (const size of SIZES) {
      const label = `List of ${size}`
      const opened = await openFolder(page, label)
      const heap = await heapMb(cdp)
      const scroll = await scrollThrough(page, label)
      const s = scroll ? `${scroll.median} / ${scroll.p95} / ${scroll.worst}, ${scroll.slow} of ${scroll.steps}` : 'no scrolling list found'
      console.log(`${label.padEnd(13)} ${String(opened.ms).padStart(7)}   ${String(opened.nodes).padStart(8)}   ${String(heap).padStart(7)}   ${s}`)
      if (size === 5000 && opts.out) await pictures(page, opts.out)
      if (opts.phone) await page.getByRole('button', { name: /^Back to/ }).click() // the iPhone goes into a folder, and out again
      else await openFolder(page, label) // close it again before the next one
    }
    reportErrors()
  } finally {
    await close()
  }
}
