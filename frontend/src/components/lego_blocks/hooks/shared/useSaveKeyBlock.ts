import { useEffect } from 'react'

/** Window-level fallback for Cmd+S. The CM6 keymap covers the editor when it
 *  has focus; this covers everywhere else the caret can be — the filename
 *  field, the settings panel — so the shortcut means the same thing wherever
 *  you are on the page. */
export function useSaveKeyBlock(requestSave: () => Promise<void>): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 's' && event.key !== 'S') return
      const isSaveChord = navigator.platform.toLowerCase().includes('mac')
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey
      if (!isSaveChord || event.altKey) return
      // Unconditional: without it Electron opens its own save dialog over the
      // note, and the browser does the same in the web build.
      event.preventDefault()
      void requestSave()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestSave])
}
