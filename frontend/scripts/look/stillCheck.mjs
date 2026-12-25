// Whether a note stands still while it is typed in: `npm run look -- still [--url URL]`, about a minute and a half.
//
// A made-up note is opened in Files, in the side drawer and as a new note, in a window that its text just fills, with
// scroll bars that take room (as with a mouse). There, whatever comes and goes under the text brings the scroll bar
// and takes it away again, and everything moves sideways (found 2026-12-25: a line "Auto-saving…" under the text, at
// every save). Every frame's places are kept, and it fails when something moved:
//   saves     words typed on one line, with pauses long enough for each save: nothing may move at all
//   longer    lines added until the text no longer fits, then taken away: nothing may move sideways
//   editing   from reading to editing: the pane keeps its width

/* global window, document, requestAnimationFrame, getComputedStyle */

const NAME = 'Standing still'
const TEXT = `# ${NAME}\n\n## What happened\nThe tide turned over the grey stones.\n\n${Array.from({ length: 14 }, (_, i) => `Line ${i + 1} of the harbour.`).join('\n\n')}\n\n## Takeaways\n`
const SAVES = 4
const EDITOR = '[data-still] .cm-content'

/** Marks the pane the note is in and what scrolls there, and keeps every place they had. */
function watchPlaces(inDrawer) {
  const seen = (el) => el.getClientRects().length > 0
  const editor = [...document.querySelectorAll(`${inDrawer ? '[role="dialog"] ' : ''}.cm-content`)].find(seen)
  // The one with a height of its own: CodeMirror's scroller is as tall as its text, except in a new note
  let pane = editor.parentElement
  while (getComputedStyle(pane).overflowY !== 'auto' || (pane.scrollHeight <= pane.clientHeight && pane.classList.contains('cm-scroller'))) pane = pane.parentElement
  pane.dataset.still = ''
  window.stillPane = pane
  const look = () => {
    if (!pane.isConnected) return
    const line = pane.querySelector('.cm-line').getBoundingClientRect()
    const place = [line.x, line.width, pane.clientWidth, line.y, pane.scrollHeight, pane.scrollTop].map((n) => Math.round(n * 10) / 10)
    if (window.stillPlaces.at(-1)?.join() !== place.join()) window.stillPlaces.push(place)
    requestAnimationFrame(look)
  }
  window.stillPlaces = []
  look()
}

/** Any tab opens a note in the drawer with this function of the app's; the page has no button for it that is always there. */
function openInDrawer(path) {
  const root = document.getElementById('root')
  const stack = [root[Object.keys(root).find((key) => key.startsWith('__reactContainer'))]]
  while (stack.length) {
    const fiber = stack.pop()
    if (fiber.memoizedProps?.value?.openFileForEdit) return fiber.memoizedProps.value.openFileForEdit(path)
    if (fiber.sibling) stack.push(fiber.sibling)
    if (fiber.child) stack.push(fiber.child)
  }
  throw new Error('the page has no drawer for notes')
}

export async function checkStill(opts, { openSession }) {
  const { page, base, close, reportErrors } = await openSession({ ...opts, files: [{ path: `${NAME}.md`, text: TEXT }], realClock: true, scrollBars: true })
  const failures = []
  /** What moved while `act` ran: all of it, or only sideways. */
  const during = async (where, what, act, sidewaysOnly) => {
    await page.evaluate(() => { window.stillPlaces = [window.stillPlaces.at(-1)] })
    await act()
    const places = (await page.evaluate(() => window.stillPlaces)).map((place) => (sidewaysOnly ? place.slice(0, 3) : place).join(', '))
    const moves = places.filter((place, i) => i > 0 && place !== places[i - 1]).length
    console.log(`${where.padEnd(9)} ${what.padEnd(8)} moved ${moves} times${moves ? `: ${[...new Set(places)].slice(0, 4).join(' | ')}` : ''}`)
    if (moves) failures.push(`${where}, ${what}`)
  }
  const sized = async (height) => { await page.setViewportSize({ width: page.viewportSize().width, height }); await page.waitForTimeout(700) }
  const typeIn = async (where) => {
    await sized(480)
    await page.evaluate(watchPlaces, where === 'drawer')
    const over = await page.evaluate(() => window.stillPane.scrollHeight - window.stillPane.clientHeight)
    if (over < 50) throw new Error(`${where}: the text is not longer than a small window`)
    const bar = await page.evaluate(() => window.stillPane.offsetWidth - window.stillPane.clientWidth)
    if (bar < 5) throw new Error('the scroll bars take no room here, so nothing was tried')
    await sized(480 + over + 10)
    await page.locator(`${EDITOR} .cm-line`).filter({ hasText: 'The tide turned' }).click()
    await page.keyboard.press('End')
    await page.waitForTimeout(2500)
    await during(where, 'saves', async () => {
      for (let save = 0; save < SAVES; save++) { await page.keyboard.type(' a', { delay: 90 }); await page.waitForTimeout(3000) }
    })
    await during(where, 'longer', async () => {
      for (const key of ['Enter', 'Backspace']) for (let i = 0; i < 4; i++) { await page.keyboard.press(key); await page.waitForTimeout(150) }
      await page.waitForTimeout(3000)
    }, true)
  }
  try {
    await page.goto(`${base}/thinking-space`)
    await page.getByText(`${NAME}.md`, { exact: true }).first().click({ timeout: 30_000 })
    const edit = page.getByRole('button', { name: 'Edit file' }).first()
    await edit.waitFor({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    await sized(2000) // all of it fits, reading and editing
    const paneWidth = () => page.evaluate(() => [...document.querySelectorAll('.ts-md-viewer-root > .relative > .overflow-y-auto')].find((el) => el.getClientRects().length).clientWidth)
    const reading = await paneWidth()
    await edit.click()
    await page.locator('.cm-content').first().waitFor()
    await sized(480) // and now it does not
    const editing = await paneWidth()
    console.log(`files     editing  the pane is ${reading} px wide while reading, ${editing} while editing`)
    if (reading !== editing) failures.push('files, editing')
    await typeIn('files')

    await page.goto(`${base}/`)
    await page.waitForTimeout(1500)
    await page.evaluate(openInDrawer, `${NAME}.md`)
    await page.locator('[role="dialog"] .cm-content').waitFor()
    await page.waitForTimeout(1500)
    await typeIn('drawer')

    await page.goto(`${base}/new-thought`)
    await page.locator('.cm-content').first().click()
    await page.keyboard.insertText(TEXT)
    await page.waitForTimeout(2500)
    await typeIn('new note')
    reportErrors()
    if (failures.length) throw new Error(`the note moves while it is typed in: ${failures.join('; ')}`)
  } finally {
    await close()
  }
}
