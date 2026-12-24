// What `npm run look` and `npm run look:app` share: the steps after a page's address, made-up files,
// and the address of a server that already runs.
//
//   tab/electricity@Add files@drop:made-up@see:7 meter readings@Enter password@type:northlight@Open
//
//   Label        click what reads Label: a button or a field by its name first, then a row or a link, then any text
//   drop:PATH    give a file, or every file in a folder, to the page as if dropped or chosen (the last place for files on screen)
//   type:words   type into the field that has the focus
//   see:words    wait until the words are on the page; the run fails when they never come
//   hold:Label   press and hold, as a finger does for a menu (`hold:300,500` for a place; look only)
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

async function click(page, label) {
  const button = page.getByRole('button', { name: label, exact: true })
  const field = page.getByLabel(label, { exact: true }).or(page.getByPlaceholder(label, { exact: true }))
  const pressed = page.locator(PRESSED).getByText(label, { exact: true })
  const target = (await button.count()) ? button : (await field.count()) ? field : (await pressed.count()) ? pressed : page.getByText(label, { exact: true })
  await target.first().click({ timeout: 8000 })
}

/** One step. `hold`: how this tool presses and holds, if it can. */
export async function takeStep(page, step, { hold } = {}) {
  const [, kind, rest] = /^(drop|type|see|hold):([\s\S]+)$/.exec(step) ?? []
  if (kind === 'drop') return giveFiles(page, rest)
  if (kind === 'type') return page.keyboard.type(rest)
  if (kind === 'see') return page.waitForFunction((words) => document.body.innerText.includes(words), rest, { timeout: SEE_MS }).catch(() => { throw new Error(`"${rest}" did not come within ${SEE_MS / 1000} s`) }) // eslint-disable-line no-undef -- runs in the page
  if (kind === 'hold') { if (!hold) throw new Error('press and hold needs a finger: npm run look -- --phone'); return hold(page, rest) }
  return click(page, step)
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
