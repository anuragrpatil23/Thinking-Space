// Times typing in a note: `npm run look -- typing [--url URL] [--profile long] [--throttle 4]`, about a minute.
//
// A short note (40 lines) and a long one (5,000 lines), both made up, are opened in the editor. In
// each, at the end and in the middle, 60 keys go in at a quick typist's pace. For each it says:
//   key to paint   from the key to the frame that shows it: what the person feels. A frame is 16 ms,
//                  so nothing reads below about 8
//   work           processor time the page spent for each key, with all that follows it, and how much of
//                  that was our code, matching styles and placing things
//   long tasks     how often, and for how long, the page was stuck for 50 ms or more
// Then it reads the file, to be sure that what was typed was saved. `--profile short|long` lists
// the functions the time went to, for that note (real names: a build made with --minify false).
// `--throttle 4` makes the page four times slower, as an old computer is.
//
// It fails when a key in the long note takes more than three times the work it takes in the short one:
// something then goes over the whole note for each key. The page has Reduce Motion on, as every look
// has; `--motion` types without it. Run both: a rule for one of them has cost 80 ms a key before.
//
// The same code gave 9 to 18 ms of work for the short note on one busy afternoon. So run it three
// times, and compare the long note with the short one of the same run, not one run with another.

/* global window, document, performance, requestAnimationFrame, PerformanceObserver, MessageChannel, navigator */

const KEYS = 60
const GAP_MS = 90
const LONG_NOTE_AT_MOST = 3 // times the short note's work; it is 1.2 to 1.5
const WORDS = 'the tide turns over the grey stones and the harbour lights come on one by one before supper'
const NOTES = {
  short: { name: 'Typing short', lines: 40 },
  long: { name: 'Typing long', lines: 5000 },
}

/** Headings, paragraphs, lists, tasks, links and bold, as a long note has them. */
export function typingNote(lines) {
  const out = ['---', 'title: Typing', 'tags: [tide, harbour]', '---', '# Typing', '']
  for (let part = 1; out.length < lines; part++) {
    out.push(`## Part ${part}`, '', `${WORDS}, and **so on** with [[Garden plan]]. ${WORDS}.`, '', `- ${WORDS}`, '- *a second thing*', `- [ ] ${WORDS}`, '', `${WORDS}. \`code\` ${WORDS}.`, '')
  }
  return `${out.slice(0, lines).join('\n')}\n`
}

function installTypingProbe() {
  const probe = { paints: [], tasks: [] }
  window.__typingProbe = probe
  document.addEventListener('keydown', () => {
    const at = performance.now()
    requestAnimationFrame(() => {
      const after = new MessageChannel() // its message comes once the frame is drawn
      after.port1.onmessage = () => { probe.paints.push(performance.now() - at); after.port1.close() }
      after.port2.postMessage(null)
    })
  }, true)
  new PerformanceObserver((list) => { for (const entry of list.getEntries()) probe.tasks.push(entry.duration) }).observe({ type: 'longtask' })
}

const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]

/** The processor time of the page's main thread so far, in ms: all of it, and three parts of it. */
async function workDone(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const ms = (name) => metrics.find((metric) => metric.name === name).value * 1000
  return [ms('TaskDuration'), ms('ScriptDuration'), ms('RecalcStyleDuration'), ms('LayoutDuration')]
}

async function timeKeys(page, cdp, mark) {
  await page.evaluate(() => { window.__typingProbe.paints = []; window.__typingProbe.tasks = [] })
  const text = ` ${mark} ${WORDS} ${WORDS}`.slice(0, KEYS)
  const before = await workDone(cdp)
  for (const key of text) {
    const started = Date.now()
    await page.keyboard.type(key)
    await page.waitForTimeout(Math.max(0, GAP_MS - (Date.now() - started)))
  }
  const work = (await workDone(cdp)).map((ms, i) => (ms - before[i]) / KEYS)
  const { paints, tasks } = await page.evaluate(() => window.__typingProbe)
  if (paints.length !== KEYS) throw new Error(`${KEYS} keys were sent and ${paints.length} reached the page`)
  paints.sort((a, b) => a - b)
  return { median: at(paints, 0.5), p95: at(paints, 0.95), worst: paints.at(-1), work, tasks: tasks.length, longest: Math.max(0, ...tasks) }
}

/** The functions most time was spent in, their own time only. */
function printProfile(profile, title) {
  const byId = new Map(profile.nodes.map((node) => [node.id, node]))
  const self = new Map()
  profile.samples.forEach((id, i) => {
    const { functionName, url, lineNumber } = byId.get(id).callFrame
    const key = `${functionName || '(no name)'}  ${url.split('/').pop().split('?')[0]}:${lineNumber + 1}`
    self.set(key, (self.get(key) ?? 0) + profile.timeDeltas[i] / 1000)
  })
  const rows = [...self].filter(([key]) => !/^\((idle|program)\)/.test(key)).sort((a, b) => b[1] - a[1]).slice(0, 25)
  console.log(`\nwhere the time went, ${title}, ms for each key:\n${rows.map(([key, ms]) => `  ${(ms / KEYS).toFixed(2).padStart(6)}  ${key}`).join('\n')}`)
}

/** The caret at the end of a line in the middle of the note, or at the note's end. */
async function placeCaret(page, where) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Meta+ArrowDown')
  if (where === 'end') return
  await page.evaluate(() => {
    let box = document.querySelector('.cm-content')
    while (box && box.scrollHeight <= box.clientHeight + 10) box = box.parentElement
    if (box) box.scrollTop = box.scrollHeight / 2
  })
  await page.waitForTimeout(500)
  const line = page.locator('.cm-line').filter({ hasText: 'the tide turns' })
  const boxes = await line.evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, height: r.height } }))
  const seen = boxes.filter((box) => box.y > 200 && box.y + box.height < 750)
  if (seen.length === 0) throw new Error('no line of the note is on the screen')
  const box = seen[Math.floor(seen.length / 2)]
  await page.mouse.click(box.x + 60, box.y + 10)
  await page.keyboard.press('End')
}

const readNote = (page, name) => page.evaluate(async (file) => {
  const vault = await (await navigator.storage.getDirectory()).getDirectoryHandle('look-vault')
  return (await (await vault.getFileHandle(file)).getFile()).text()
}, `${name}.md`)

export async function benchTyping(opts, { openSession }) {
  const files = Object.values(NOTES).map(({ name, lines }) => ({ path: `${name}.md`, text: typingNote(lines) }))
  const { page, base, close, reportErrors } = await openSession({ ...opts, files, initScript: installTypingProbe, realClock: true })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' })
    const rows = []
    for (const [size, { name, lines }] of Object.entries(NOTES)) {
      await page.goto(`${base}/thinking-space`)
      await page.getByText(`${name}.md`, { exact: true }).first().click({ timeout: 30_000 })
      await page.getByRole('button', { name: 'Edit file' }).first().click({ timeout: 30_000 })
      await page.locator('.cm-content').first().waitFor()
      await page.waitForTimeout(opts.wait * 1000)
      if (opts.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle })
      for (const where of ['end', 'middle']) {
        await placeCaret(page, where)
        await page.waitForTimeout(1500)
        const profiled = opts.profile === size
        if (profiled) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start') }
        const mark = `mark-${size}-${where}`
        rows.push({ note: `${lines} lines, ${where}`, mark, name, ...await timeKeys(page, cdp, mark) })
        if (profiled) printProfile((await cdp.send('Profiler.stop')).profile, `${size} note, ${where}`)
      }
      if (opts.throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      await page.waitForTimeout(3500) // the save that follows a pause
      const saved = await readNote(page, name)
      for (const { mark } of rows.filter((row) => row.name === name)) if (!saved.includes(mark)) throw new Error(`"${mark}" was typed and is not in ${name}.md`)
    }
    console.log(`\n${''.padEnd(20)}${'key to paint, ms'.padStart(28)}${'work per key, ms'.padStart(32)}${'long tasks'.padStart(20)}`)
    console.log(`${''.padEnd(20)}${'median / p95 / worst'.padStart(28)}${'all: script, style, layout'.padStart(32)}${'count, longest'.padStart(20)}`)
    for (const r of rows) console.log(`${r.note.padEnd(20)}${[r.median, r.p95, r.worst].map((ms) => ms.toFixed(0)).join(' / ').padStart(28)}${`${r.work[0].toFixed(1)}: ${r.work.slice(1).map((ms) => ms.toFixed(1)).join(', ')}`.padStart(32)}${`${r.tasks}, ${r.longest.toFixed(0)} ms`.padStart(20)}`)
    console.log(`${KEYS} keys in each, ${GAP_MS} ms apart; all of it was saved`)
    for (const where of ['end', 'middle']) {
      const [short, long] = Object.values(NOTES).map(({ lines }) => rows.find((row) => row.note === `${lines} lines, ${where}`).work[0])
      if (long > short * LONG_NOTE_AT_MOST) throw new Error(`a key at the ${where} of the long note takes ${long.toFixed(1)} ms of work, in the short one ${short.toFixed(1)}: something goes over the whole note`)
    }
    reportErrors()
  } finally {
    await close()
  }
}
