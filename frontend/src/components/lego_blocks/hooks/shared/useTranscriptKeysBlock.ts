import { useEffect, type RefObject } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

/** The keys of an open transcript: j and k for prompts, n and N for hits, / for
    the search field. */
export function useTranscriptKeysBlock({ enabled, searchRef, stepHit, stepPrompt }: {
  enabled: boolean
  searchRef: RefObject<HTMLInputElement | null>
  stepHit: (dir: 1 | -1) => void
  stepPrompt: (dir: 1 | -1) => void
}): void {
  // Deaf to keys while its place is hidden behind another (the shell keeps places mounted).
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (!shownRef.current) return
      const typing = e.target instanceof HTMLElement
        && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'j') stepPrompt(1)
      else if (e.key === 'k') stepPrompt(-1)
      else if (e.key === 'n') stepHit(1)
      else if (e.key === 'N') stepHit(-1)
      else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      } else return
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, searchRef, stepPrompt, stepHit, shownRef])
}
