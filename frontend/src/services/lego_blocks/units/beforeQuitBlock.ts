/** Run `work` before the desktop app quits; main waits for it, for a moment. Gives back what stops it.
 *  Nothing happens elsewhere: there `pagehide` is all there is. */
export function beforeQuitBlock(work: () => Promise<unknown>): () => void {
  const api = (window as unknown as {
    electronAPI?: { onFlushBeforeQuit?: (handler: (done: () => void) => void) => () => void }
  }).electronAPI
  return api?.onFlushBeforeQuit?.((done) => { void work().catch(() => undefined).then(done) }) ?? (() => {})
}
