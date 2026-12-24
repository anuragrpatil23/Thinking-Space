// Pictures of any page of the hidden desktop app, reached by steps: for what the web app cannot do,
// such as a tab that reads the PDFs dropped on it.
//
//   npm run look:app -- tab/electricity@drop:made-up@see:Waiting tab/electricity@March --out DIR
//
// The steps are look's (scripts/look/steps.mjs). Each page is loaded anew, in one vault: what the first
// brought in is there for the next. One picture a page, at its end.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { routeSteps, takeStep } from '../look/steps.mjs'

/** The window that shows `page`. Not "the first window": once a PDF was read, that is the hidden reader's. */
export async function pictureOf(app, page) {
  const window = await app.browserWindow(page)
  const png = await window.evaluate(async ({ webContents }) => {
    // The first picture of an unseen window can be an old frame; asking for it draws a new one.
    await webContents.capturePage()
    await new Promise((done) => setTimeout(done, 600))
    return (await webContents.capturePage()).resize({ width: 1400 }).toPNG().toString('base64')
  })
  return Buffer.from(png, 'base64')
}

/** @returns how many pages could not be reached */
export async function shootPages({ app, page }, routes, { out, dark = false, wait = 1.5, width }) {
  /* global location, localStorage -- used inside evaluate, which runs in the page */
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 300)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text().slice(0, 300)) })
  if (width) await (await app.browserWindow(page)).evaluate((window, wide) => window.setSize(wide, window.getSize()[1]), width)
  // The app follows the hour of the day unless told.
  await page.evaluate((mode) => localStorage.setItem('ltm-app-color-mode', mode), dark ? 'dark' : 'light')
  let failed = 0
  const taken = new Map()
  for (const route of routes) {
    const { path, steps, name } = routeSteps(route)
    let why = ''
    // Loaded anew, so a dialog the last page ended in is gone. What was saved stays.
    await page.evaluate((to) => { location.hash = to }, `/${path}`)
    await page.reload()
    // In a narrow window the rail is a drawer, and its button stands in the bar.
    await page.locator('a[href*="/settings"], [aria-label="Open navigation"]').first().waitFor()
    await page.waitForTimeout(wait * 1000)
    for (const step of steps) {
      try {
        await takeStep(page, step)
      } catch (error) {
        why = `stopped at "${step}": ${String(error.message ?? error).split('\n')[0]}`
        failed += 1
        break
      }
      await page.waitForTimeout(wait * 1000)
    }
    // The same page asked for twice is there before and after: two pictures.
    const nth = (taken.get(name) ?? 0) + 1
    taken.set(name, nth)
    const file = `${name}${nth > 1 ? `-${nth}` : ''}.png`
    writeFileSync(join(out, file), await pictureOf(app, page))
    console.log(`  ${file}${why ? `  FAIL  ${why}` : ''}`)
  }
  console.log(errors.length ? `page errors (${errors.length}):\n  ${[...new Set(errors)].slice(0, 12).join('\n  ')}` : 'page errors: none')
  return failed
}
