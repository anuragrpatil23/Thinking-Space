// A question put to a page in a `<webview>` that is answered when something happens there (a scroll, a key, a step of a
// drawing). When the page goes first, the answer never comes, and Electron keeps the promise for as long as the app is
// open. What waited on it was kept too: the webview and all the header around it, for every page ever opened. So what
// Electron keeps knows only an empty cell once nobody waits any more.

interface AskedWebviewBlock { executeJavaScript?: (code: string) => Promise<unknown> }

export interface WebviewWaitBlock {
  /** Asks, and lets the question before it go. It throws, as the webview does, where there is no page yet. */
  ask: (script: string) => Promise<unknown>
  /** Nobody waits any more: what was asked is never answered, and holds nothing. */
  stop: () => void
}

export function webviewWaitBlock(webview: AskedWebviewBlock): WebviewWaitBlock {
  let cell: { settle: ((answer: Promise<unknown>) => void) | null } = { settle: null }
  const stop = () => { cell.settle = null }
  return {
    stop,
    ask(script) {
      stop()
      const answer = webview.executeJavaScript?.(script)
      if (!answer) return Promise.resolve(undefined)
      cell = { settle: null }
      const promise = new Promise<unknown>((resolve) => { cell.settle = resolve })
      passOn(answer, cell)
      return promise
    },
  }
}

/** Apart from the above, so that what the promise keeps has nothing in reach but the cell. */
function passOn(answer: Promise<unknown>, cell: { settle: ((answer: Promise<unknown>) => void) | null }): void {
  const settle = () => { cell.settle?.(answer); cell.settle = null }
  answer.then(settle, settle)
}
