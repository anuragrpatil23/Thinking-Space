// Whether somebody types in the app, or the app is writing a file, in any of its windows: for work on the whole
// folder that must not come in between. The browser's lock tells the other windows, so nothing is stored or sent.

const NAME = 'app-at-work'
/** How long after the last key somebody still counts as typing. */
const TYPING_MS = 60_000

let writes = 0

/** The other windows see it until `done`; nobody waits for the lock. Tests in Node have none. */
function tellWindows(done: Promise<unknown>): void {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  void locks?.request(NAME, { mode: 'shared' }, () => done.catch(() => undefined)).catch(() => undefined)
}

export function whileWritingBlock<T>(work: () => Promise<T>): Promise<T> {
  writes += 1
  const done = (async () => work())().finally(() => { writes -= 1 })
  tellWindows(done)
  return done
}

let endTyping: (() => void) | null = null
let typingTimer: ReturnType<typeof setTimeout> | undefined

const onTyped = () => {
  clearTimeout(typingTimer)
  if (!endTyping) tellWindows(new Promise<void>((resolve) => { endTyping = resolve }))
  typingTimer = setTimeout(stopTyping, TYPING_MS)
}
const stopTyping = () => {
  clearTimeout(typingTimer)
  endTyping?.()
  endTyping = null
}

/** Notices typing in this window. Returns what ends it. */
export function noticeTypingBlock(): () => void {
  for (const sign of ['keydown', 'input']) window.addEventListener(sign, onTyped, { capture: true, passive: true })
  return () => {
    for (const sign of ['keydown', 'input']) window.removeEventListener(sign, onTyped, { capture: true })
    stopTyping()
  }
}

export async function isAppAtWorkBlock(): Promise<boolean> {
  if (writes > 0 || endTyping) return true
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  return Boolean((await locks?.query())?.held?.some(lock => lock.name === NAME))
}
