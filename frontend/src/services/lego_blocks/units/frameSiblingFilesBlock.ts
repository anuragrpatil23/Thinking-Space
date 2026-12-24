// ⚠ SECURITY-CRITICAL: which files an untrusted HTML page of the vault may ask
// the app for, in the web app and on the iPhone and iPad. Letting a path through
// that leads above the page's own folder lets any HTML file in the vault read the
// person's other notes and, where the page has the network, send them away. For
// user-requested changes: explain the risk in plain language and get an explicit
// yes first (docs/contracts/SECURITY.md § Security-critical files).
//
// The desktop app serves a page from its own folder (vaultHtmlPageBlock in main).
// Elsewhere the page is a sandboxed frame with no address of its own, so a
// relative `fetch` leads nowhere. There a short script put in the copy shown
// passes such a `fetch` to the app by message, and the app answers with the
// file's bytes. This file is the text work: the script, and the check of a path.
// Reading is frameSiblingReaderBlock; who is listened to, useFrameSiblingFilesBlock.

import { isExternalDocumentPathBlock } from './externalDocumentPathBlock'
import { isLinkedDocumentPathBlock } from './linkedDocumentPathBlock'

export const FRAME_SIBLING_MESSAGE_BLOCK = 'thinking-space-sibling-file'

export const FRAME_SIBLING_LIMITS_BLOCK = {
  /** One file. */
  fileBytes: 20 * 1024 * 1024,
  /** Everything one shown page is given, from when it opens until it is opened again. */
  totalBytes: 200 * 1024 * 1024,
  /** Questions one shown page may ask, refused ones too. */
  requests: 2000,
  /** Questions not answered yet. The script keeps to it by itself; past it the app refuses. */
  inFlight: 8,
  /** Files read at the same moment: each may be 20 MB, and a phone holds it twice while reading. */
  readsAtOnce: 2,
  /** Characters in a path. */
  pathLength: 1024,
} as const

/** What goes back to the page: the file's bytes, that there is none, or why not. Never a path. */
export type FrameSiblingAnswerBlock =
  | { bytes: ArrayBuffer; type: string }
  | { missing: true }
  | { refused: string }

const OUTSIDE = 'A page may only ask for files in its own folder or a folder below it, by a relative path.'

/** The page's own folder in the vault ('' for the top), or null for a page that gets no files: a linked one, one outside the vault, or a path that is not plain. */
export function frameSiblingFolderBlock(pagePath: string | null | undefined): string | null {
  if (!pagePath || isExternalDocumentPathBlock(pagePath) || isLinkedDocumentPathBlock(pagePath)) return null
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(pagePath)) return null
  const parts = pagePath.split('/')
  if (parts.some(part => part.trim() === '' || part === '.' || part === '..')) return null
  return parts.slice(0, -1).join('/')
}

/** One part of the asked path as the disk will see it, or null when it is refused. */
function plainPartBlock(raw: string): string | null {
  let part: string
  try { part = decodeURIComponent(raw) } catch { return null }
  // a slash that was hidden in the encoding, control characters, and a second layer of encoding
  // eslint-disable-next-line no-control-regex
  if (/[/\\\u0000-\u001f\u007f-\u009f]/.test(part) || /%[0-9a-f]{2}/i.test(part)) return null
  // characters nobody sees (some disks drop them) must not hide a leading dot
  const seen = part.replace(/\p{Cf}/gu, '').trim()
  // every name with a leading dot: `..`, `.git`, `.obsidian`, `.env`
  return seen === '' || seen.startsWith('.') ? null : part
}

/**
 * The parts below the page's folder that a page's `fetch('<asked>')` means, or
 * why it is refused. Nothing is looked up: a refusal never says what is there.
 * It is decoded once, as an address is, and a `?` or `#` with what follows is dropped.
 */
export function frameSiblingPartsBlock(asked: unknown): { parts: string[] } | { refused: string } {
  if (typeof asked !== 'string' || asked.length > FRAME_SIBLING_LIMITS_BLOCK.pathLength) return { refused: OUTSIDE }
  const parts: string[] = []
  // `./` says "here", and is the one dot allowed: written out, not encoded
  for (const raw of asked.replace(/[?#][\s\S]*$/, '').split('/').filter((part, i, all) => part !== '.' || i === all.length - 1)) {
    const part = plainPartBlock(raw)
    if (part === null) return { refused: OUTSIDE }
    parts.push(part)
  }
  // `@linked/…` at the top of the vault is not a folder there: it leads to linked folders and repos
  if (isLinkedDocumentPathBlock(`${parts.join('/')}/`)) return { refused: OUTSIDE }
  return { parts }
}

/** A word only this showing of the page knows: a site the frame later goes to does not have it. */
export function frameSiblingKeyBlock(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

/** Just after the doctype, before anything of the page: the parser opens <html> and <head> around it. Before the doctype it would change how the page is laid out. */
function startOfPageBlock(html: string): number {
  let at = 0
  for (;;) {
    while (at < html.length && /\s/.test(html[at])) at += 1
    if (!html.startsWith('<!--', at)) break
    const end = html.indexOf('-->', at + 2)
    if (end < 0) return 0
    at = end + 3
  }
  if (!/^<!doctype/i.test(html.slice(at, at + 9))) return 0
  const end = html.indexOf('>', at)
  return end < 0 ? 0 : end + 1
}

/**
 * The page with the script that answers its relative `fetch`. Only a text that is
 * no address by itself is taken; every other one goes to the browser's own `fetch`,
 * and so does everything once the page names another <base>. Each question carries
 * its own port, so the answer reaches the document that asked and no later one.
 */
export function withFrameSiblingFetchBlock(html: string, key: string): string {
  const script = `<script>(() => {
  document.currentScript.remove()
  if (parent === window) return
  const real = window.fetch, up = window.parent, Channel = MessageChannel, Answer = Response, waiting = []
  let busy = 0
  const next = () => { while (busy < ${FRAME_SIBLING_LIMITS_BLOCK.inFlight} && waiting.length) if (waiting.shift()()) busy += 1 }
  const ask = (path, signal) => new Promise((done, fail) => {
    const stop = () => fail(signal.reason)
    if (signal) { if (signal.aborted) return stop(); signal.addEventListener('abort', stop, { once: true }) }
    waiting.push(() => {
      if (signal && signal.aborted) return false
      const { port1, port2 } = new Channel()
      port1.onmessage = (e) => {
        port1.close(); busy -= 1; next()
        const a = e.data
        if (a.bytes) done(new Answer(a.bytes, { status: 200, headers: { 'content-type': a.type } }))
        else if (a.missing) done(new Answer('Not found', { status: 404, statusText: 'Not Found' }))
        else fail(new TypeError(a.refused))
      }
      up.postMessage({ tag: ${JSON.stringify(FRAME_SIBLING_MESSAGE_BLOCK)}, key: ${JSON.stringify(key)}, path }, '*', [port2])
      return true
    })
    next()
  })
  window.fetch = function fetch(input, init) {
    if (typeof input !== 'string' || !/^blob:/i.test(document.baseURI)) return real.apply(window, arguments)
    try { new URL(input) } catch {
      if (init && init.method && String(init.method).toUpperCase() !== 'GET') return Promise.reject(new TypeError('A file beside the page can only be read.'))
      return ask(input, init && init.signal)
    }
    return real.apply(window, arguments)
  }
})()</script>`
  const at = startOfPageBlock(html)
  return html.slice(0, at) + script + html.slice(at)
}
