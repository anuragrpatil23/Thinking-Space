// A newer version of this person's own copy lies ready (electron/src/lego_blocks/shipReadyBlock.ts). Only the
// installed desktop app has one; everywhere else the answer is no. One state for all who show it: the foot of
// the rail, the top bar's menu and the dot on its button.

export type UpdateReadyStateBlock = 'none' | 'ready' | 'restarting'

/** Longer than quitting takes when a page still saves: then it did not go, and can be pressed again. */
const GIVEN_UP_AFTER_MS = 60_000

let state: UpdateReadyStateBlock = 'none'
let stop = () => {}
let givenUp: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function become(next: UpdateReadyStateBlock): void {
  if (next === state) return
  state = next
  listeners.forEach(listener => listener())
}

function watch(): () => void {
  const api = window.electronAPI
  if (!api?.updateReadyGet) return () => {}
  let isOver = false
  // Once it is being put in there is no longer one that is ready, but the app is still here for a moment.
  const say = (isReady: boolean) => { if (!isOver && state !== 'restarting') become(isReady ? 'ready' : 'none') }
  const unhear = api.onUpdateReadyChanged?.(say)
  void api.updateReadyGet().then(say).catch(() => undefined)
  return () => { isOver = true; unhear?.(); clearTimeout(givenUp); state = 'none' }
}

export const readUpdateReadyBlock = (): UpdateReadyStateBlock => state

export function subscribeUpdateReadyBlock(listener: () => void): () => void {
  if (listeners.size === 0) stop = watch()
  listeners.add(listener)
  return () => { if (listeners.delete(listener) && listeners.size === 0) stop() }
}

/** The app is asked to quit, saves what is open, and comes back as the new version. */
export async function restartForUpdateBlock(): Promise<void> {
  if (state !== 'ready') return
  become('restarting')
  givenUp = setTimeout(() => become('ready'), GIVEN_UP_AFTER_MS)
  if (await window.electronAPI?.updateRestart?.().catch(() => false)) return
  // Nothing is there to put it in any more: a button that does nothing would be worse than none.
  clearTimeout(givenUp)
  become('none')
}
