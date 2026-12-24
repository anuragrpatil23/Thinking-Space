import { useEffect, useState } from 'react'
import { X, ChevronLeft } from 'lucide-react'
import CanvasWebRegionPickerBlock, { PREVIEW_WIDTH, type WebRegionSpec } from '@/components/lego_blocks/integrations/CanvasWebRegionPickerBlock'
import { useCanvasThemeBlock, type CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import type { WebSiteBlock } from '@/services/lego_blocks/units/webSiteBlock'
import { readWebSitePreferencesOrch } from '@/services/orchestrators/webSiteOrch'

interface Props {
  onPick: (spec: WebRegionSpec) => void
  onClose: () => void
}

function SiteList({ sites, theme, onChoose }: { sites: WebSiteBlock[]; theme: CanvasThemeTokens; onChoose: (site: WebSiteBlock) => void }) {
  return (
    <div style={{ padding: 12, maxHeight: '70vh', overflowY: 'auto' }}>
      {sites.length === 0 ? (
        <div style={{ padding: 16, color: theme.popoverTextMuted, fontSize: 12 }}>
          No Web tab sites yet. Open the Web tab and add a bookmark first.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {sites.map(s => (
            <button
              key={s.id}
              onClick={() => onChoose(s)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                padding: '8px 12px',
                border: 'none',
                background: 'transparent',
                color: theme.popoverText,
                cursor: 'default',
                textAlign: 'left',
                borderRadius: 6,
              }}
              onMouseEnter={e =>
                (e.currentTarget.style.background = theme.popoverHighlight)
              }
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ fontSize: 13, fontWeight: 500 }}>{s.name}</span>
              <span style={{ fontSize: 11, color: theme.popoverTextMuted }}>{s.url}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function CanvasWebWidgetPickerBlock({ onPick, onClose }: Props) {
  const theme = useCanvasThemeBlock()
  const [sites, setSites] = useState<WebSiteBlock[]>([])
  const [site, setSite] = useState<WebSiteBlock | null>(null)

  useEffect(() => {
    let cancelled = false
    void readWebSitePreferencesOrch().then(prefs => {
      if (cancelled) return
      setSites(prefs.bookmarks)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        zIndex: 250,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        onMouseDown={e => e.stopPropagation()}
        style={{
          width: PREVIEW_WIDTH + 24,
          maxWidth: '95vw',
          maxHeight: '95vh',
          background: theme.popoverBg,
          border: `1px solid ${theme.popoverBorder}`,
          borderRadius: 12,
          boxShadow: theme.isDark
            ? '0 24px 60px rgba(0,0,0,0.6)'
            : '0 24px 60px rgba(20,20,24,0.2)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderBottom: `1px solid ${theme.popoverBorder}`,
            color: theme.popoverText,
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {site && (
              <button
                onClick={() => setSite(null)}
                aria-label="Back"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  border: 'none',
                  background: 'transparent',
                  color: theme.popoverTextMuted,
                  cursor: 'default',
                  padding: 2,
                }}
              >
                <ChevronLeft size={16} />
              </button>
            )}
            <span>
              {site ? `Drag to select region · ${site.name}` : 'Add widget — pick a site'}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              display: 'flex',
              alignItems: 'center',
              border: 'none',
              background: 'transparent',
              color: theme.popoverTextMuted,
              cursor: 'default',
              padding: 4,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {site
          ? <CanvasWebRegionPickerBlock site={site} theme={theme} onPick={onPick} />
          : <SiteList sites={sites} theme={theme} onChoose={setSite} />}
      </div>
    </div>
  )
}
