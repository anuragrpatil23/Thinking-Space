import { useEffect, useState } from 'react'
import UrlDocumentBlock from '@/components/lego_blocks/integrations/UrlDocumentBlock'
import type { CanvasWebWidgetTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import type { WebSiteBlock } from '@/services/lego_blocks/units/webSiteBlock'
import { readWebSitePreferencesOrch } from '@/services/orchestrators/webSiteOrch'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

interface Props {
  tile: CanvasWebWidgetTile
  /** Externally provided suspend flag — true when the tile is off-canvas. */
  suspended: boolean
  /** Bumping this remounts the underlying webview to force a fresh load. */
  reloadKey: number
}

// Tall buffer below the region so the webview has somewhere to render content
// that may overflow the capture box (e.g. dynamic widgets that grow vertically).
const HEIGHT_BUFFER_PX = 200

export default function CanvasWebWidgetBlock({ tile, suspended, reloadKey }: Props) {
  const theme = useCanvasThemeBlock()
  const [site, setSite] = useState<WebSiteBlock | null>(null)
  const [siteLookupFailed, setSiteLookupFailed] = useState(false)
  const [autoTick, setAutoTick] = useState(0)

  // Auto-refresh interval. Skipped when the tile is offscreen (suspended)
  // to avoid burning CPU/network reloading a webview no one can see.
  useEffect(() => {
    if (!tile.refreshSec || suspended) return
    const id = setInterval(() => setAutoTick(t => t + 1), tile.refreshSec * 1000)
    return () => clearInterval(id)
  }, [tile.refreshSec, suspended])

  // Global ⌘R / top-bar refresh also reloads this widget — but only if the
  // user already opted in to auto-refresh on this tile. Tiles without a
  // refresh cadence are assumed to hold state worth preserving (auth, forms,
  // scroll), so we leave them alone.
  useEffect(() => {
    if (!tile.refreshSec) return
    return addGlobalSyncRefreshListenerBlock(() => {
      setAutoTick(t => t + 1)
    })
  }, [tile.refreshSec])

  useEffect(() => {
    let cancelled = false
    void readWebSitePreferencesOrch()
      .then(prefs => {
        if (cancelled) return
        const match = prefs.bookmarks.find(b => b.id === tile.siteId) ?? null
        setSite(match)
        setSiteLookupFailed(match === null)
      })
      .catch(() => {
        if (cancelled) return
        setSiteLookupFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [tile.siteId])

  if (siteLookupFailed || !site) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: theme.tileTextMuted,
          fontSize: 12,
          padding: 12,
          textAlign: 'center',
        }}
      >
        {siteLookupFailed
          ? 'This widget points at a Web tab site that no longer exists.'
          : 'Opening the site…'}
      </div>
    )
  }

  // Page render box: matches the width used during capture; height generous
  // enough to contain region + buffer so the clipped area is always populated.
  const pageHeight = tile.region.y + tile.region.h + HEIGHT_BUFFER_PX

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: theme.tileBg,
      }}
    >
      {/* Title bar — gives the tile a non-webview click target so the
          parent tile's focus handler fires. Without this, the <webview>
          fills the whole tile body and swallows every pointer event,
          leaving only the 1px border as a clickable focus surface. */}
      <div
        title={site.url}
        style={{
          padding: '6px 12px',
          borderBottom: `1px solid ${theme.tileBorder}`,
          background: theme.toolbarBg,
          color: theme.tileTextMuted,
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.01em',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          flexShrink: 0,
          cursor: 'default',
        }}
      >
        {site.name}
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          position: 'relative',
          overflow: 'hidden',
          // Fill behind the webview so dark mode doesn't flash bright grey/
          // white before the page paints or while the tile is suspended.
          // Solid (not the translucent tileBg token) so the underlying canvas
          // backdrop never bleeds through.
          background: theme.isDark ? '#141418' : '#ffffff',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: -tile.region.x,
            top: -tile.region.y,
            width: tile.pageWidth,
            height: pageHeight,
          }}
        >
          <UrlDocumentBlock
            key={`${reloadKey}-${autoTick}`}
            url={site.url}
            partition={site.partition}
            hideHeader
            suspended={suspended}
            pageColorScheme={theme.isDark ? 'dark' : 'light'}
            className="absolute inset-0"
          />
        </div>
      </div>
    </div>
  )
}
