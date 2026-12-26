// What `npm run look` and `npm run look:app` share: the steps after a page's address, made-up files,
// and the address of a server that already runs.
//
//   tab/electricity@Add files@drop:made-up@see:7 meter readings@Enter password@type:northlight@Open
//
//   Label        click what reads Label: a button or a field by its name first, then a row or a link, then any text;
//                in the open dialog, panel or menu first, then on the page behind it
//   drop:PATH    give a file, or every file in a folder, to the page as if dropped or chosen (the last place for files on screen)
//   menu:Label   right-click what reads Label, in a table first
//   type:words   type into the field that has the focus, or the open dialog's first when none in it has
//   see:words    wait until the words are on the page; the run fails when they never come
//   on:words     the run fails when what has the focus does not say the words (its name, or what is in it)
//   hold:Label   press and hold, as a finger does for a menu (`hold:300,500` for a place; look only)
//   tap:Label    a finger's short tap, also in a book's own page (`tap:300,500` for a place; look only)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const SEE_MS = 30_000
/** What takes a click, so that "Songs" is the sidebar's row and not a heading that says the same. */
const PRESSED = 'a, button, summary, label, [role="button"], [role="link"], [role="tab"], [role="option"], [role="treeitem"], [role="menuitem"], [role="radio"], [role="row"]'

/** Files as bytes: the hidden app's walls keep it from opening anything outside its own room. */
export function filesAt(path) {
  const at = resolve(path)
  const all = statSync(at).isDirectory() ? readdirSync(at).filter((name) => !name.startsWith('.')).sort().map((name) => join(at, name)).filter((file) => statSync(file).isFile()) : [at]
  if (all.length === 0) throw new Error(`no files in ${path}`)
  return all.map((file) => ({ name: basename(file), mimeType: 'application/octet-stream', buffer: readFileSync(file) }))
}

async function giveFiles(page, path) {
  const files = filesAt(path)
  const places = await page.locator('input[type="file"]').elementHandles()
  // The input itself is never drawn; the place it belongs to is.
  for (const place of places.reverse()) {
    if (await place.evaluate((input) => Boolean(input.parentElement?.getClientRects().length))) return place.setInputFiles(files)
  }
  throw new Error('no place for files is on the page')
}

/** What is open over the page, the last opened first. */
async function openOver(page) {
  return (await page.locator('[role="dialog"]:visible, [role="alertdialog"]:visible, [role="menu"]:visible, [role="listbox"]:visible').all()).reverse()
}

/** What a press on `label` lands on: the page behind a dialog often has a button that says the same. */
export async function findPressed(page, label) {
  for (const place of [...await openOver(page), page]) {
    const button = place.getByRole('button', { name: label, exact: true })
    const field = place.getByLabel(label, { exact: true }).or(place.getByPlaceholder(label, { exact: true }))
    const pressed = place.locator(PRESSED).getByText(label, { exact: true })
    for (const found of [button, field, pressed, place.getByText(label, { exact: true })]) {
      if (await found.count()) return found.first()
    }
  }
  return page.getByText(label, { exact: true }).first()
}

async function type(page, words) {
  const [over] = await openOver(page)
  const field = over?.locator('input:not([type="file"], [type="checkbox"], [type="radio"], [type="range"]):visible, textarea:visible, [contenteditable="true"]:visible').first()
  if (field && await field.count() && !(await over.locator(':focus').count())) await field.click({ timeout: 8000 })
  return page.keyboard.type(words)
}

/** One step. `hold`: how this tool presses and holds, if it can. */
export async function takeStep(page, step, { hold, tap } = {}) {
  const [, kind, rest] = /^(drop|menu|type|press|see|on|hold|tap):([\s\S]+)$/.exec(step) ?? []
  if (kind === 'drop') return giveFiles(page, rest)
  if (kind === 'menu') {
    const cell = page.locator('table').getByText(rest, { exact: true })
    return (await cell.count() ? cell.first() : await findPressed(page, rest)).click({ button: 'right', timeout: 8000 })
  }
  if (kind === 'type') return type(page, rest)
  if (kind === 'press') return page.keyboard.press(rest)
  if (kind === 'see') return page.waitForFunction((words) => document.body.innerText.includes(words), rest, { timeout: SEE_MS }).catch(() => { throw new Error(`"${rest}" did not come within ${SEE_MS / 1000} s`) }) // eslint-disable-line no-undef -- runs in the page
  if (kind === 'on') {
    const at = await page.evaluate(() => { const el = document.activeElement; return `${el?.getAttribute('aria-label') ?? ''} ${el?.getAttribute('title') ?? ''} ${el?.textContent?.slice(0, 200) ?? ''} <${el?.tagName.toLowerCase()}>` }) // eslint-disable-line no-undef -- runs in the page
    if (!at.includes(rest)) throw new Error(`the focus is not on "${rest}" but on "${at.trim()}"`)
    return
  }
  if (kind === 'hold') { if (!hold) throw new Error('press and hold needs a finger: npm run look -- --phone'); return hold(page, rest) }
  if (kind === 'tap') { if (!tap) throw new Error('a tap needs a finger: npm run look -- --phone or --pad'); return tap(page, rest) }
  const found = await findPressed(page, step)
  await found.click({ timeout: 8000 }).catch(async (error) => {
    throw await found.count() ? error : new Error(`nothing says "${step}": a step is all the words of what is pressed, as they stand there`)
  })
}

/** `route@step@step` taken apart, and the picture's name. */
export function routeSteps(route) {
  const [path, ...steps] = route.split('@')
  return { path, steps, name: (route || 'home').replace(/[^a-z0-9-]+/gi, '_').slice(0, 120) }
}

/** --add-files FILE.json: { "path": "text" }, or { "path": { "base64": "…" } } for a PDF. */
export function addedFiles(file) {
  return Object.entries(JSON.parse(readFileSync(file, 'utf8'))).map(([path, text]) => (typeof text === 'string' ? { path, text } : { path, ...text }))
}

/** The app's own address on a server: `http://localhost:5173` is enough, as the dev server says it. */
export function appAddress(url) {
  const at = new URL(/^https?:\/\//i.test(url) ? url : `http://${url}`)
  const path = at.pathname.replace(/\/+$/, '')
  return `${at.origin}${path || '/thinking-space'}`
}

/** Says why before a browser is started, instead of pictures of a page that is not the app. */
export async function assertAppAt(address) {
  const answer = await fetch(`${address}/`).catch(() => null)
  if (!answer) throw new Error(`Nothing answers at ${address}. Is the dev server up (./build.sh dev)?`)
  if (!answer.ok || !(await answer.text()).includes('id="root"')) throw new Error(`${address} answers, but not with the app (${answer.status}). The app is at /thinking-space on its server.`)
}
