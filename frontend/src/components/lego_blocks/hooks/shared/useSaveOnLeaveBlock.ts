import { useEffect, useRef } from 'react'

import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'

/** Saves what is unsaved when the document goes away without being asked first: another page, the window closing.
 *  `save` answers whether it landed; when it did not, `asText` is kept as a draft that New Note offers. */
export function useSaveOnLeaveBlock(unsaved: boolean, save: () => Promise<boolean>, asText: () => string): void {
  const latest = useRef({ unsaved, save, asText })
  latest.current = { unsaved, save, asText }
  useEffect(() => {
    const leave = () => {
      if (!latest.current.unsaved) return
      // Kept first: the window may be gone before the save has answered.
      const forget = keepTextAsDraftBlock(latest.current.asText())
      void latest.current.save().then((saved) => { if (saved) forget() })
    }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [])
}
