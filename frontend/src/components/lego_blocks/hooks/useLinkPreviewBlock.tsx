// Hover preview for links to notes: rest on a link for a moment and a card shows
// the note's title, summary and first lines (LinkPreviewCardBlock), so checking
// what a link points at does not mean leaving the page.
//
// The caller says how an href becomes a vault path (wikilinks and plain links
// resolve differently); a link that resolves to nothing (external, missing) shows
// no card. Any scroll, key, click or leaving the link hides it.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import LinkPreviewCardBlock from '@/components/lego_blocks/units/ui/LinkPreviewCardBlock'
import { readLinkPreviewOrch, type LinkPreviewOrch } from '@/services/orchestrators/fileSystemOrch'

export const LINK_PREVIEW_DELAY_MS_BLOCK = 450

interface ShownState {
  rect: { left: number; top: number; bottom: number }
  path: string
  preview: LinkPreviewOrch | null
}

export interface LinkPreviewBlockApi {
  show: (href: string, anchor: HTMLElement) => void
  hide: () => void
  card: ReactNode
}

export function useLinkPreviewBlock(resolvePath: (href: string) => Promise<string | null>): LinkPreviewBlockApi {
  const [shown, setShown] = useState<ShownState | null>(null)
  const resolveRef = useRef(resolvePath)
  resolveRef.current = resolvePath
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tokenRef = useRef(0)

  const hide = useCallback(() => {
    tokenRef.current += 1
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    setShown(prev => (prev ? null : prev))
  }, [])

  const show = useCallback((href: string, anchor: HTMLElement) => {
    hide()
    const token = tokenRef.current
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void (async () => {
        const path = await resolveRef.current(href).catch(() => null)
        if (token !== tokenRef.current || !path || !anchor.isConnected) return
        const box = anchor.getBoundingClientRect()
        const rect = { left: box.left, top: box.top, bottom: box.bottom }
        setShown({ rect, path, preview: null })
        const preview = await readLinkPreviewOrch(path)
        if (token !== tokenRef.current) return
        if (!preview) { setShown(null); return }
        setShown({ rect, path, preview })
      })()
    }, LINK_PREVIEW_DELAY_MS_BLOCK)
  }, [hide])

  const visible = shown !== null
  useEffect(() => {
    if (!visible) return
    window.addEventListener('scroll', hide, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('blur', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [hide, visible])

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  const card = shown ? (
    <LinkPreviewCardBlock
      anchorRect={shown.rect}
      path={shown.path}
      title={shown.preview?.title ?? shown.path.split('/').pop() ?? shown.path}
      summary={shown.preview?.summary}
      excerpt={shown.preview?.excerpt ?? ''}
      loading={!shown.preview}
    />
  ) : null

  return { show, hide, card }
}
