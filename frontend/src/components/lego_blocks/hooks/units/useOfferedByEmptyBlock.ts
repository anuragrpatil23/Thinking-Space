import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react'

/** Where an empty page says what it offers ("Add laptop"), so that the page's header does not offer it a second time. */
export const EmptyOffersContext = createContext<((label: string) => () => void) | null>(null)

/** For the page: what the empty states on it offer now, and how they say so. */
export function useOfferedByEmptyBlock(): { offered: readonly string[]; offer: (label: string) => () => void } {
  const [offered, setOffered] = useState<readonly string[]>([])
  const offer = useCallback((label: string) => {
    setOffered(all => [...all, label])
    return () => setOffered((all) => {
      const at = all.indexOf(label)
      return at < 0 ? all : all.filter((_, index) => index !== at)
    })
  }, [])
  return { offered, offer }
}

/** For the empty state. Before the page is painted, so that no button is seen to go. */
export function useOffersInsteadBlock(label: string | undefined): void {
  const offer = useContext(EmptyOffersContext)
  useLayoutEffect(() => (offer && label ? offer(label) : undefined), [offer, label])
}
