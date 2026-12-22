import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { PanelLeftOpen, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'

// The slide-over frame every right-hand sheet is built on: the scrim, the
// resizable panel, its surface and layer, and Esc to close. What goes inside
// (a header, a scrolling body, a pinned footer) is the sheet's own.
//
// It exists because each sheet used to copy this, and the copies drifted: one
// scrim was lighter, one surface ignored the card token, one Esc only worked
// with focus inside, and sheets on z-50 sat under drawers on z-121. Change the
// frame here and every sheet changes with it.
//
// The panel is a flex column that does not scroll itself. A sheet that is one
// reading column wraps its content in a `min-h-0 flex-1 overflow-auto` body
// (DrawerShellBlock does); a form gives its body that and pins its footer.

export function SheetFrameBlock({
  sheetKey,
  defaultWidth,
  minWidth,
  onClose,
  ariaLabel,
  as: Panel = 'div',
  onSubmit,
  className,
  aside,
  children,
}: {
  /** Where the dragged width is remembered. */
  sheetKey: string
  defaultWidth: number
  minWidth?: number
  onClose: () => void
  ariaLabel: string
  /** A form sheet makes the panel itself the form, so its pinned footer can submit. */
  as?: 'div' | 'form'
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void
  className?: string
  /** Drawn outside the sheet, on the dimmed page just left of its edge, with no ground of its own. Wide screens only. */
  aside?: ReactNode
  children: ReactNode
}) {
  // Opened from a place now hidden behind another (the shell keeps places mounted): not drawn,
  // and deaf to keys, until the place is shown again. A portal is outside the hidden place.
  const shown = useRouteActivityBlock()
  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const target = e.target
      if (target instanceof Element && target.closest('[data-prevent-sheet-escape="true"]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, shown])

  const sheet = useResizableSheetBlock(sheetKey, defaultWidth, minWidth ? { minWidth } : undefined)
  // The aside needs room left of the sheet: in a narrow window it is not drawn at all rather than crushed.
  const [viewport, setViewport] = useState(() => (typeof window === 'undefined' ? 0 : window.innerWidth))
  useEffect(() => {
    if (!aside) return
    const onResize = () => setViewport(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [aside])
  const asideRoom = viewport - Math.min(viewport * 0.96, sheet.width)
  // Without room, the aside waits behind a small button on the sheet's edge and opens over the sheet when asked.
  const [asideOpen, setAsideOpen] = useState(false)

  return createPortal(
    // Hidden, not removed, while its place is hidden: what is typed in it stays (DURABILITY).
    <div style={shown ? SHOWN_STYLE : HIDDEN_STYLE} aria-hidden={shown ? undefined : true}>
    <>
      {/* No-drag, the sheet and its backdrop: the window's drag strip along the top would otherwise take the
          clicks meant for whatever a sheet puts there (its Back button), as Electron hit-tests drag regions
          beneath anything drawn over them. */}
      <div className="fixed inset-0 z-[120] ltm-scrim [-webkit-app-region:no-drag]" onClick={onClose} />
      <SheetResizeHandleBlock {...sheet.handle} />
      {aside && asideRoom < 320 && (
        <>
          <button
            type="button"
            onClick={() => setAsideOpen(value => !value)}
            aria-expanded={asideOpen}
            aria-label="Where this sits"
            title="Where this sits"
            style={{ right: `calc(min(96vw, ${sheet.width}px) - 18px)` }}
            className="fixed top-20 z-[123] flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-md hover:text-foreground"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          {asideOpen && (
            <>
              <div className="fixed inset-0 z-[123]" onClick={() => setAsideOpen(false)} />
              {/* A click inside (a box opening its level) closes it too. */}
              <div
                onClick={() => setAsideOpen(false)}
                style={{ right: `calc(min(96vw, ${sheet.width}px) - min(360px, 90vw) - 24px)` }}
                className="fixed top-32 z-[124] max-h-[calc(100vh-10rem)] w-[min(360px,90vw)] overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl"
              >
                {aside}
              </div>
            </>
          )}
        </>
      )}
      {aside && asideRoom >= 320 && (
        <div style={{ right: `min(96vw, ${sheet.width}px)`, width: `min(460px, calc(100vw - min(96vw, ${sheet.width}px)))` }} className="pointer-events-none fixed inset-y-0 z-[121] flex flex-col overflow-y-auto px-6 pb-8 pt-20">
          <div className="pointer-events-auto">{aside}</div>
        </div>
      )}
      {/* `bg-card`, not `bg-background`: the page background is a faint grey
          that the panel was inheriting, so a sheet read as a dimmer copy of the
          page instead of a sheet lifted off it. */}
      <Panel
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onSubmit={onSubmit as never}
        data-ltm-sheet=""
        style={{ width: `min(96vw, ${sheet.width}px)` }}
        className={cn(
          'fixed inset-y-0 right-0 z-[121] flex flex-col overflow-hidden [-webkit-app-region:no-drag] border-l border-black/[0.06] bg-card pt-[max(env(safe-area-inset-top),3.5rem)] shadow-modal animate-slide-in dark:border-white/[0.06] sm:pt-0',
          sheet.resizing && 'select-none',
          className,
        )}
      >
        {children}
      </Panel>
    </>
    </div>,
    document.body,
  )
}

/** The close button every sheet's header ends with. */
export function SheetCloseButtonBlock({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClose}
      className={cn('rounded-md p-1 text-muted-foreground hover:bg-muted', className)}
      aria-label="Close"
    >
      <X className="h-5 w-5" />
    </button>
  )
}

const SHOWN_STYLE = { display: 'contents' } as const
const HIDDEN_STYLE = { display: 'contents', visibility: 'hidden', pointerEvents: 'none' } as const
