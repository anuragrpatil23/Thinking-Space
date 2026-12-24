// The moments after which this page may never run again. On a phone `pagehide` does not come when the app goes to
// the back, and iOS may end it there without a word: so also when the page is hidden, and, earlier still, when the
// app stops being the active one (AppDelegate.swift says so: the app switcher, a call, the lock button).

export const APP_INACTIVE_EVENT_BLOCK = 'ltm-app-inactive'

/** Calls `leave` at each of them, while it can still write synchronously. Gives back what ends it. */
export function onLeavingAppBlock(leave: () => void): () => void {
  const hidden = () => { if (document.visibilityState === 'hidden') leave() }
  const always = ['beforeunload', 'pagehide', APP_INACTIVE_EVENT_BLOCK]
  for (const name of always) window.addEventListener(name, leave)
  document.addEventListener('visibilitychange', hidden)
  return () => {
    for (const name of always) window.removeEventListener(name, leave)
    document.removeEventListener('visibilitychange', hidden)
  }
}
