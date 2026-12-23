// The one thing a live vault page may ask of the tab showing it: open a topic,
// by name. The page posts `{ open: 'how-attention-works' }` to its parent. In
// the web app that is the app; in the desktop app's <webview> a page is its own
// parent, so a script the app runs in it hears the message and hands it on.
//
// The page is untrusted. A request is a name and nothing more: never a path,
// an address or a command (SECURITY.md, "A live page may ask for a topic").
// Who is listening decides whether it knows the name.

const MAX_NAME = 120
// letters, digits, spaces, `_`, `.` and `-`: no slash, colon, `#`, `?` or markup can get through
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u

/** The name asked for, or null for anything that is not exactly `{ open: '<name>' }`. */
export function parsePageTopicRequestBlock(data: unknown): string | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const keys = Object.keys(data), name = (data as { open?: unknown }).open
  if (keys.length !== 1 || typeof name !== 'string' || name.length > MAX_NAME) return null
  return NAME.test(name) ? name : null
}

/** Run in a <webview>'s page: wait for the next request it posts to itself, and return it as one JSON string. Nothing in it comes from the page or the vault. */
export const PAGE_TOPIC_WAIT_SCRIPT_BLOCK = `new Promise((done) => {
  const hear = (e) => { const d = e.data
    if (e.source !== window || !d || typeof d !== 'object' || Object.keys(d).length !== 1 || typeof d.open !== 'string' || d.open.length > ${MAX_NAME}) return
    removeEventListener('message', hear); done(JSON.stringify({ open: d.open })) }
  addEventListener('message', hear)
})`

/** Read what the script above returned. */
export function parsePageTopicReplyBlock(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null
  try { return parsePageTopicRequestBlock(JSON.parse(raw)) } catch { return null }
}
