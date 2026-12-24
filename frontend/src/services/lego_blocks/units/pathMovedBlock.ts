// "This file or folder has another place now": said once by the app's own renames and moves (moveWithLinksOrch),
// heard by every window, so that what stands open on it elsewhere follows it.

export interface PathMovedBlock {
  /** Relative to the vault: a file, or a folder with all that is in it. */
  from: string
  to: string
}

type Listener = (move: PathMovedBlock, isFromHere: boolean) => void
const listeners = new Set<Listener>()
let otherWindows: BroadcastChannel | null = null

export function announcePathMovedBlock(move: PathMovedBlock): void {
  for (const listener of [...listeners]) listener(move, true)
  otherWindows?.postMessage(move)
}

/** `isFromHere`: it was done in this window, not in another. */
export function onPathMovedBlock(listener: Listener): () => void {
  listeners.add(listener)
  if (!otherWindows && typeof BroadcastChannel !== 'undefined') {
    otherWindows = new BroadcastChannel('thinkspc:path-moved')
    otherWindows.onmessage = (event: MessageEvent<PathMovedBlock>) => { for (const each of [...listeners]) each(event.data, false) }
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    otherWindows?.close()
    otherWindows = null
  }
}
