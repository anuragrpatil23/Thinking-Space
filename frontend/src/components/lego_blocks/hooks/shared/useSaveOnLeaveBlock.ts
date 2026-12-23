import { useEffect, useRef } from 'react'

/** Saves what is unsaved when the document goes away without being asked first: another page, the window closing. */
export function useSaveOnLeaveBlock(unsaved: boolean, save: () => Promise<unknown>): void {
  const latest = useRef({ unsaved, save })
  latest.current = { unsaved, save }
  useEffect(() => {
    const leave = () => { if (latest.current.unsaved) void latest.current.save() }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [])
}
