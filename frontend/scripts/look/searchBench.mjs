// Times ⌘K on the made-up vault: `npm run look -- search [--vault small|lived] [--throttle 4]`.
// Each round loads the page anew. `opens` is from the key to the field, `first` from the words to the
// note of that name on screen (the first search also reads the index), `next` the same for a second
// search, `inside` until a note found by the words in it is there, and `longest` the longest task.

/* global window, document, performance, PerformanceObserver */

const ROUNDS = 5

export async function benchSearch(opts, { openSession }) {
  const files = [{ path: 'Notes/Tuesday.md', text: '---\ntitle: Tuesday\n---\n# Tuesday\n\nNothing much.\n\nThe zebrafinch came to the window again.\n' }]
  const probe = () => {
    window.__long = []
    new PerformanceObserver((list) => { for (const { duration } of list.getEntries()) window.__long.push(duration) }).observe({ type: 'longtask', buffered: false })
  }
  const { page, base, close, reportErrors } = await openSession({ ...opts, files, initScript: probe, realClock: true })
  try {
    const cdp = await page.context().newCDPSession(page)
    const until = async (words) => {
      const from = await page.evaluate(() => performance.now())
      await page.waitForFunction((said) => said ? [...document.querySelectorAll('[role="option"]')].some((row) => row.textContent.includes(said)) : document.activeElement?.closest('[role="dialog"]'), words, { polling: 'raf' }).catch((error) => { throw new Error(`${words ?? 'the field'} never came: ${error.message}`) })
      return Math.round(await page.evaluate(() => performance.now()) - from)
    }
    const rows = []
    for (let round = 0; round < ROUNDS; round++) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await page.goto(`${base}/thinking-space`)
      await page.getByText('Garden plan.md').first().waitFor()
      // The walk of the vault after a start has to be over, or the first search is timed with it.
      await page.waitForTimeout(opts.vault === 'lived' ? 9000 : 1500)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle ?? 1 })
      await page.evaluate(() => { window.__long.length = 0 })
      const row = {}
      await page.keyboard.press('Meta+k')
      row.opens = await until(null)
      for (const [name, typed, seen] of [['first', 'garden plan', 'Garden plan'], ['next', 'every shape', 'Every shape'], ['inside', 'zebrafinch', 'Tuesday']]) {
        await page.keyboard.press('Meta+a')
        await page.keyboard.press('Backspace')
        await page.waitForTimeout(300)
        // What was visited or changed lately is listed before anything is typed.
        await page.keyboard.insertText('qqqq')
        await page.waitForTimeout(name === 'first' ? 0 : 400)
        await page.keyboard.press('Meta+a')
        await page.keyboard.insertText(typed)
        row[name] = await until(seen)
      }
      await page.waitForTimeout(500)
      row.longest = Math.round(await page.evaluate(() => Math.max(0, ...window.__long)))
      rows.push(row)
    }
    console.log(`\n${'ms'.padEnd(10)}median   all`)
    for (const name of Object.keys(rows[0])) {
      const all = rows.map((row) => row[name]).sort((a, b) => a - b)
      console.log(`${name.padEnd(10)}${String(all[Math.floor(all.length / 2)]).padEnd(9)}${all.join(' ')}`)
    }
    reportErrors()
  } finally { await close() }
}
