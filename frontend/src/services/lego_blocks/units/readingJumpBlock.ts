// "Open this document at this mark."
//
// The Reading tab knows a mark and its document; the reader that will show it
// is a different component, reached by navigating to the file. This is the
// note passed between them: left just before navigating, taken once by the
// reader when it has the document open.
//
// In memory only. It is an intention of the next few seconds, not state — a
// reader opened later, or after a relaunch, should open where the reader left
// off, not where a forgotten note says.

export interface ReadingJumpBlock {
  path: string
  /** PDF */
  page?: number
  /** EPUB */
  cfi?: string
  /** Reflowing text */
  quote?: string
  markId?: string
}

const JUMP_TTL_MS_BLOCK = 30_000
export const READING_JUMP_EVENT_BLOCK = 'thinkspc:reading-jump'

let pending: { jump: ReadingJumpBlock; at: number } | null = null

export function requestReadingJumpBlock(jump: ReadingJumpBlock, now: number = Date.now()): void {
  pending = { jump, at: now }
  /* A reader that already has this document open hears it here; one that is
     about to open takes it on load. */
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(READING_JUMP_EVENT_BLOCK))
}

/** The jump for this document, left where it is: for a reader that has yet to find the place. */
export function peekReadingJumpBlock(path: string, now: number = Date.now()): ReadingJumpBlock | null {
  if (pending && now - pending.at > JUMP_TTL_MS_BLOCK) pending = null
  return pending?.jump.path === path ? pending.jump : null
}

/** The jump for this document, once. Null when there is none or it is stale. */
export function takeReadingJumpBlock(path: string, now: number = Date.now()): ReadingJumpBlock | null {
  const jump = peekReadingJumpBlock(path, now)
  if (jump) pending = null
  return jump
}
