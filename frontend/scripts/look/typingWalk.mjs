// Random walks over an open note with the real editor: `npm run look -- walk [--walks N] [--from SEED] [--why steps]`, some 12 s each.
//
// tests/savingWalk.test.tsx does thousands of these with a stand-in for the text editor. This does a few in a real page:
// real keys at the end or the start of a line, on a vault that answers late, while another writer, a refresh, a rename,
// a move, Done, Edit, another note and a page loaded anew come in between; every other walk on a page six times slower. At the end every word must be in a file or in a draft, whole, and the
// page must show what is in the file. It prints the steps of a walk that fails.

/* global window, document, localStorage */

const STEPS = ['type', 'type', 'type', 'type', 'type', 'type', 'enter', 'undo and redo', 'pause', 'long pause', 'save', 'done', 'edit', 'edit', 'other writes', 'refresh', 'rename', 'leave', 'back', 'back', 'back', 'edit', 'move', 'reload']

function randomOf(seed) {
  let state = seed * 2654435761 >>> 0
  return () => {
    state = state + 0x6d2b79f5 >>> 0
    let mixed = Math.imul(state ^ state >>> 15, 1 | state)
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296
  }
}

/** The app's own modules, on a dev server: the same ones the page runs. */
async function takeHold() {
  const from = (path) => import(/* @vite-ignore */ new URL(`src/${path}`, document.querySelector('script[src*="src/main"]').src.replace(/src\/main.*/, '')).pathname)
  const [fsBlock, refresh, moved, files] = await Promise.all([
    from('services/lego_blocks/integrations/fsBlock.ts'), from('services/lego_blocks/units/globalSyncRefreshBlock.ts'), from('services/lego_blocks/units/openFilesBlock.ts'),
    from('services/orchestrators/fileSystemOrch.ts'),
  ])
  const fs = fsBlock.getVaultFS()
  const raw = { read: fs.read.bind(fs), write: fs.write.bind(fs) }
  const late = () => new Promise((done) => { const by = Math.random(); setTimeout(done, by < 0.6 ? by * 10 : by < 0.9 ? by * 100 : 600) })
  for (const name of ['read', 'stat', 'exists', 'write', 'create', 'process', 'rename']) {
    const work = fs[name]?.bind(fs)
    if (work) fs[name] = async (...args) => { await late(); try { return await work(...args) } finally { await late() } }
  }
  const walk = { place: '' }
  moved.onFileMovedBlock((was, is) => { if (was === walk.place) walk.place = is })
  Object.assign(walk, {
    make: async (path, text) => { walk.place = path; await raw.write(path, text) },
    refresh: () => refresh.dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true }),
    move: async (folder) => { await fs.mkdir(folder); return files.moveVaultPathOrch(walk.place, folder).then(() => null, (error) => String(error)) },
    rename: (name) => files.renameVaultPathOrch(walk.place, name).then(() => null, (error) => String(error)),
    // One step for the page: it is read and written before anything of the app's comes in between, or not at all
    otherWrites: async (word) => {
      const path = walk.place
      const text = await raw.read(path).catch(() => null)
      if (text === null) return false
      try { await raw.write(path, `${text.replace(/\n$/, '')}\n${word}\n`, { expected: text }) } catch { return false }
      moved.tellFileSavedBlock(path)
      return true
    },
    read: () => raw.read(walk.place).catch(() => null),
  })
  window.typingWalk = walk
}

/** Every text there is, by its path in the page's private folder, and what the device keeps. */
async function everyText() {
  const out = {}
  const look = async (dir, at) => {
    for await (const [name, one] of dir.entries()) {
      if (one.kind === 'directory') await look(one, `${at}${name}/`)
      else if (/\.md$/.test(name)) out[at + name] = await (await one.getFile()).text()
    }
  }
  const vault = await (await window.navigator.storage.getDirectory()).getDirectoryHandle('look-vault')
  await look(vault, '')
  return { files: out, device: Object.values({ ...localStorage }).join('\n') }
}

const onScreen = () => [...document.querySelectorAll('.cm-content')].filter((el) => el.getClientRects().length).map((el) => [...el.querySelectorAll('.cm-line')].map((line) => line.textContent).join('\n'))[0] ?? null

/** So that a walk that does nothing is not taken for one that goes well: how often each step was done, and was not there. */
const did = {}

async function walk(page, seed, opts) {
  const random = randomOf(seed)
  const pick = (from) => from[Math.floor(random() * from.length)]
  const steps = Array.from({ length: 10 + Math.floor(random() * 14) }, () => ({ do: pick(STEPS), where: pick(['end', 'end', 'end', 'line end', 'line start']), ms: pick([0, 0, 5, 40, 200, 700]) }))
  const first = `walks/walk ${seed}.md`
  await page.evaluate(([path, text]) => window.typingWalk.make(path, text), [first, `${seed % 2 ? '' : '---\ntitle: A\n---\n'}first line\n\nsecond line\n`])
  const open = async (path) => { await page.evaluate((to) => { window.history.pushState({}, '', to); window.dispatchEvent(new window.PopStateEvent('popstate')) }, `/thinking-space/thinking-space?file=${encodeURIComponent(path)}`) }
  const editor = page.locator('.cm-content:visible').first()
  const press = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click({ timeout: 1200 }).then(() => true, () => false)
  await open(first)
  await page.getByRole('button', { name: 'Edit file' }).filter({ visible: true }).first().click()
  await editor.waitFor()
  await editor.click()
  const words = []
  const done = []
  const waiting = []
  /** The place is asked for before the page goes: what it still renames may be there or not. */
  const reload = async () => {
    await Promise.all(waiting.splice(0))
    const place = await page.evaluate(() => window.typingWalk.place)
    await page.reload()
    await page.getByText('Garden plan.md', { exact: true }).first().waitFor({ timeout: 30_000 })
    await page.evaluate(takeHold)
    await page.evaluate((path) => { window.typingWalk.place = path }, place)
    await open(place)
    here = true
  }
  let here = true
  for (const [at, step] of steps.entries()) {
    let isDone = true
    if (step.do === 'type') {
      isDone = await editor.evaluate((el) => { if (!el.contains(document.activeElement)) el.focus(); return true }, null, { timeout: 100 }).catch(() => false)
      if (isDone && here) {
        if (step.where === 'end') await page.keyboard.press('Meta+ArrowDown')
        else await page.keyboard.press(step.where === 'line end' ? 'End' : 'Home')
        const word = `w${seed}x${at}w`
        await page.keyboard.type(step.where === 'line start' ? `${word} ` : ` ${word}`, { delay: pick([0, 0, 8, 30]) })
        // The editor may have gone in the middle of the word (Done, a rename): what of it was typed is not a word
        words.push(word)
      } else isDone = false
    } else if (step.do === 'enter' && here) await page.keyboard.press('Enter')
    else if (step.do === 'undo and redo' && here) {
      const before = await page.evaluate(onScreen)
      await page.keyboard.press('Meta+z')
      await page.keyboard.press('Meta+Shift+z')
      // Undone just as Done takes the editor away, a redo has nothing left to do: those words are the person's own to undo
      const after = await page.evaluate(onScreen)
      if (before && after) for (const word of words.filter((one) => before.includes(one) && !after.includes(one))) words.splice(words.indexOf(word), 1)
    } else if (step.do === 'save') await page.keyboard.press('Meta+s')
    else if (step.do === 'done') isDone = here && await press('Done')
    else if (step.do === 'edit') isDone = here && await press('Edit file')
    else if (step.do === 'other writes') { const word = `o${seed}x${at}o`; isDone = await page.evaluate((text) => window.typingWalk.otherWrites(text), word); if (isDone) words.push(word) } else if (step.do === 'refresh') await page.evaluate(() => window.typingWalk.refresh())
    else if (step.do === 'rename') waiting.push(page.evaluate((name) => window.typingWalk.rename(name), `walk ${seed} named ${at}.md`))
    else if (step.do === 'move') waiting.push(page.evaluate((folder) => window.typingWalk.move(folder), `walks/moved ${at}`))
    else if (step.do === 'reload') await reload()
    else if (step.do === 'leave') { await open('Garden plan.md'); here = false } else if (step.do === 'back') { await open(await page.evaluate(() => window.typingWalk.place)); here = true }
    await page.waitForTimeout(step.do === 'long pause' ? 2500 : step.ms)
    done.push(`${step.do}${step.do === 'type' ? ` ${step.where}` : ''} ${step.ms}${isDone ? '' : ' (not there)'}`)
    if (opts.why) console.log(`  ${done.at(-1)}: ${JSON.stringify(await page.evaluate(onScreen))}`)
    did[step.do] ??= [0, 0]
    did[step.do][isDone ? 0 : 1] += 1
  }
  await Promise.all(waiting)
  await page.waitForTimeout(4500)
  const lost = async () => {
    const { files, device } = await page.evaluate(everyText)
    const kept = Object.values(files).join('\n')
    return { missing: words.filter((word) => !kept.includes(word) && !device.includes(word)), files }
  }
  const wrong = []
  const [shown, inFile, asks] = await Promise.all([page.evaluate(onScreen), page.evaluate(() => window.typingWalk.read()), page.getByText(/changed on disk|changed since/i).filter({ visible: true }).count()])
  const lines = (text) => text.replace(/^---\n[^]*?\n---\n/, '').split('\n').map((line) => line.trim()).filter(Boolean).join('\n')
  if (here && shown !== null && !asks && lines(shown) !== lines(inFile ?? '')) wrong.push(`on screen ${JSON.stringify(lines(shown))}, in the file ${JSON.stringify(lines(inFile ?? ''))}`)
  await open('Garden plan.md')
  await page.waitForTimeout(3000)
  const { missing, files } = await lost()
  if (missing.length) wrong.push(`lost: ${missing.join(' ')}\n  files: ${JSON.stringify(Object.entries(files).filter(([path, text]) => /walk/.test(path) || text.includes(`${seed}x`)))}`)
  return { words: words.length, asks, wrong: wrong.length ? `seed ${seed}: ${done.join(' → ')}\n  ${wrong.join('\n  ')}` : null }
}

export async function walkTyping(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, realClock: true })
  try {
    const from = opts.from ?? 1
    const failed = []
    let words = 0
    let asked = 0
    await page.goto(`${base}/thinking-space`)
    await page.getByText('Garden plan.md', { exact: true }).first().waitFor({ timeout: 30_000 })
    await page.evaluate(takeHold)
    const cdp = await page.context().newCDPSession(page)
    for (let seed = from; seed < from + (opts.walks ?? 10); seed++) {
      // Every other one as an old computer: the page is drawn late
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: seed % 2 ? 1 : 6 })
      const result = await walk(page, seed, opts)
      words += result.words
      asked += result.asks ? 1 : 0
      if (result.wrong) { failed.push(result.wrong); console.log(result.wrong) }
    }
    console.log(`steps: ${Object.entries(did).map(([name, [yes, no]]) => `${name} ${yes}${no ? ` (${no} not there)` : ''}`).join(', ')}`)
    console.log(`${opts.walks ?? 10} walks, ${words} words, ${asked} ended asking which version to keep, ${failed.length} went wrong`)
    reportErrors()
    if (failed.length) throw new Error('a word was lost, or the page shows another text than the file')
  } finally {
    await close()
  }
}
