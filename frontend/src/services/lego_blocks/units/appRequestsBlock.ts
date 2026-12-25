// Things a page may ask the app around it to do: open the AI engine and runs sheet or the debug
// console, read the folder again, open a new note or today's. The sheets and the sync belong to App.tsx; a page (Settings)
// that points at them asks here instead of being handed App's setters through every route.

export type AppRequestBlock = 'ai-runs' | 'debug-console' | 'sync' | 'new-note' | 'todays-note'

const APP_REQUEST_EVENT_BLOCK = 'ltm:app-request'

export function requestAppBlock(request: AppRequestBlock): void {
  window.dispatchEvent(new CustomEvent<AppRequestBlock>(APP_REQUEST_EVENT_BLOCK, { detail: request }))
}

export function onAppRequestBlock(listener: (request: AppRequestBlock) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<AppRequestBlock>).detail)
  window.addEventListener(APP_REQUEST_EVENT_BLOCK, handler)
  return () => window.removeEventListener(APP_REQUEST_EVENT_BLOCK, handler)
}
