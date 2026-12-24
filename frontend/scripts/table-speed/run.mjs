#!/usr/bin/env node
// How fast the shared table is, on made-up rows in a real Chrome (hidden).
// Needs the dev server: `node scripts/table-speed/run.mjs http://localhost:5173/thinking-space 1000 20000 100000`
// Each figure is milliseconds until the page has been drawn again (the middle of
// three tries), and how many cells were drawn for it. The dev build of React is
// slower than the app's: compare the figures with each other.
/* global window, document, requestAnimationFrame, MessageChannel */
import { chromium } from 'playwright-core'

const [base, ...sizes] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
const table = {}
for (const size of sizes) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', error => console.log('PAGE ERROR', String(error).slice(0, 300)))
  await page.goto(`${base}/scripts/table-speed/index.html?rows=${size}`)
  await page.waitForFunction(() => window.speed?.table > 0, null, { timeout: 60_000 })
  const took = { 'first draw': `${Math.round(await page.evaluate(() => window.speed.table))} ms, ${await page.evaluate(() => window.speed.cells)} cells` }
  // One thing done in the page: until it is painted, and the longest the page did not answer.
  const measure = async (name, act, tries = 3) => {
    const times = [], cells = []
    for (let i = 0; i < tries; i++) {
      const [ms, drawn] = await page.evaluate(async ([source, turn]) => {
        const drawnBefore = window.speed.cells
        const painted = () => new Promise(done => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(); c.port2.postMessage(0) }))
        await painted(); await painted()
        const from = performance.now()
        await new Function('turn', 'painted', `return (async () => { ${source} })()`)(turn, painted)
        // Twice: what hangs on a scroll is drawn in the frame after it.
        await painted(); await painted()
        return [performance.now() - from, window.speed.cells - drawnBefore]
      }, [act, i])
      times.push(ms); cells.push(drawn)
    }
    took[name] = `${Math.round(middle(times))} ms, ${middle(cells)} cells`
  }
  const head = name => `[...document.querySelectorAll('th button')].find(b => b.textContent.trim() === '${name}')`
  const box = `[...document.querySelectorAll('div')].find(d => d.querySelector(':scope > table, :scope > div > table') && d.scrollHeight > d.clientHeight + 50)`
  await measure('sort by numbers', `${head('Column 3')}.click()`)
  await measure('sort by words', `${head('Column 0')}.click()`)
  await measure('sort by a few words', `${head('Column 1')}.click()`)
  await measure('one wheel scroll', `${box}.scrollTop += 400`, 5)
  await measure('60 frames of scrolling', `for (let i = 0; i < 60; i++) { ${box}.scrollTop += 300; await painted() }`)
  await measure('jump to the middle', `const b = ${box}; b.scrollTop = b.scrollHeight * (0.3 + turn / 5)`)
  await measure('open a filter', `[...document.querySelectorAll('th button[aria-haspopup]')].find(b => /Column 1[: ]|Column 1$/.test(b.getAttribute('aria-label'))).click()`, 1)
  await measure('filter by a value', `[...document.querySelectorAll('[data-ltm-popover] input[type=checkbox], [data-ltm-popover] [role=checkbox]')][1 + turn].click()`)
  await page.keyboard.press('Escape')
  // Only a table with a selection has these; before, there is nothing to measure.
  if (await page.evaluate(() => Boolean(document.querySelector('td[data-col]')))) {
    await page.evaluate(() => [...document.querySelectorAll('.ltm-table-card button')].find(b => b.textContent === 'Clear')?.click())
    await page.waitForTimeout(100)
    const press = `const fire = (el, type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: 600, clientY: 400 })); const at = () => [...document.querySelectorAll('tr[data-line]')]`
    await measure('drag over 500 rows', `${press}; const b = ${box}; b.scrollTop = 0; await painted(); await painted(); fire(at()[0].cells[2], 'pointerdown'); let line = 0; while (line < 500) { b.scrollTop += 330; await painted(); line += 10; const r = document.querySelector('tr[data-line="' + line + '"]'); if (r) fire(r.cells[4], 'pointermove') } fire(document.body, 'pointerup')`)
    await measure('select all', `${box}.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true }))`)
    // Its field is there once Find is pressed.
    await page.evaluate(() => { if (!document.querySelector('[data-table-tools] input')) document.querySelector('[data-table-tools] [aria-label="Find in the table"]').click() })
    await page.waitForSelector('[data-table-tools] input')
    await measure('type in Find', `const f = document.querySelector('[data-table-tools] input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, 'tomato ' + (turn + 1)); f.dispatchEvent(new Event('input', { bubbles: true }))`)
// Until the rows are there, not only the letter: another word each time.
    await measure('until Find has its rows', `const word = ['basil', 'kale', 'mint'][turn]; const f = document.querySelector('[data-table-tools] input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, word + ' 1'); f.dispatchEvent(new Event('input', { bubbles: true })); while (!document.querySelector('tr[data-line] td')?.textContent.toLowerCase().startsWith(word)) await painted()`)
  }
  table[size] = took
  await page.close()
}
await browser.close()
const names = Object.keys(Object.values(table)[0])
console.log(['', ...sizes.map(size => `${Number(size).toLocaleString('en-US')} rows`)].join(' | '))
for (const name of names) console.log([name, ...sizes.map(size => table[size][name])].join(' | '))
