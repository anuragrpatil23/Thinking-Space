// A newer version of this person's own copy lies ready (electron/src/lego_blocks/shipReadyBlock.ts). Only the
// installed desktop app has one; everywhere else the answer is no.

export function watchUpdateReadyBlock(onChange: (isReady: boolean) => void): () => void {
  const api = window.electronAPI
  if (!api?.updateReadyGet) return () => {}
  let isOver = false
  const say = (isReady: boolean) => { if (!isOver) onChange(isReady) }
  const stop = api.onUpdateReadyChanged?.(say)
  void api.updateReadyGet().then(say).catch(() => undefined)
  return () => { isOver = true; stop?.() }
}

/** The app is asked to quit, saves what is open, and comes back as the new version. */
export const restartForUpdateBlock = (): Promise<boolean> => window.electronAPI?.updateRestart?.().catch(() => false) ?? Promise.resolve(false)
