import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useOpensFromBlock } from '@/components/lego_blocks/hooks/shared/useOpensFromBlock'
import { usePictureZoomBlock } from '@/components/lego_blocks/hooks/shared/usePictureZoomBlock'
import { useReadyPictureBlock } from '@/components/lego_blocks/hooks/shared/useReadyPictureBlock'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { PictureStageBlock, PictureZoomControlBlock, StagedPictureBlock } from '@/components/lego_blocks/units/ui/PictureStageBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import type { PictureStartBlock } from '@/services/lego_blocks/units/pictureZoomBlock'

interface ViewerFrame {
  title: string
  /** The number it is known by where it came from. */
  number?: number
  caption?: ReactNode
  onClose: () => void
  /** One of several: to the one before and the one after, each left out where there is none. */
  onEarlier?: () => void
  onLater?: () => void
}

/** A picture over the whole window, as Quick Look shows one: whole and sharp, and it zooms. */
export function PictureViewerBlock({ pictureKey, read, alt, ...frame }: ViewerFrame & { pictureKey: string; read: () => Promise<string>; alt: string }) {
  const { ready, problem } = useReadyPictureBlock(pictureKey, read)
  return (
    <ViewerFrameBlock {...frame} waiting={ready ? undefined : problem ?? 'Loading…'}>
      {ready && <StagedPictureBlock picture={ready} alt={alt} />}
    </ViewerFrameBlock>
  )
}

/** The window, its one line, and the room for whatever is looked at. */
export function ViewerFrameBlock({ title, number, caption, onClose, onEarlier, onLater, starts, waiting, children }: ViewerFrame & {
  starts?: PictureStartBlock
  /** Said in the room while there is nothing to look at. */
  waiting?: string
  children?: ReactNode
}) {
  const surface = useRef<HTMLDivElement | null>(null)
  useOpensFromBlock(surface)
  const isOneOfSeveral = !!(onEarlier || onLater)
  const zoom = usePictureZoomBlock({
    starts,
    onSwipe: isOneOfSeveral ? (by) => { const go = by > 0 ? onLater : onEarlier; go?.(); return !!go } : undefined,
  })
  const onKeyDown = (event: KeyboardEvent) => {
    const isPlain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey
    if (isOneOfSeveral && isPlain && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault()
      event.stopPropagation()
      ;(event.key === 'ArrowLeft' ? onEarlier : onLater)?.()
      return
    }
    zoom.onKey(event)
  }
  return (
    <OverlaySurfaceBlock layer={130} onClose={onClose} focusIn="always" data-prevent-sheet-escape="true">
      <div
        ref={surface}
        role="dialog"
        aria-modal="true"
        aria-label={number === undefined ? title : `${number}. ${title}`}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="fixed inset-0 flex flex-col bg-ground pb-[var(--ltm-safe-bottom,0px)] pt-[max(0.75rem,var(--ltm-safe-top,0px))] outline-none ltm-opens [-webkit-app-region:no-drag]"
      >
        <PictureStageBlock zoom={zoom} onBeside={onClose} className="mx-3 flex-1">{children}</PictureStageBlock>
        {waiting && <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-body text-muted-foreground">{waiting}</p>}
        <div className="flex min-h-11 shrink-0 items-center gap-2 px-3 text-body text-muted-foreground">
          {isOneOfSeveral && (
            <div className="flex shrink-0">
              <IconButtonBlock icon={ChevronLeft} label="Earlier" size="sm" disabled={!onEarlier} onClick={onEarlier} />
              <IconButtonBlock icon={ChevronRight} label="Later" size="sm" disabled={!onLater} onClick={onLater} />
            </div>
          )}
          <p className="min-w-0 flex-1 truncate [@media(pointer:coarse)]:line-clamp-2 [@media(pointer:coarse)]:whitespace-normal">
            <span className="text-foreground">{number !== undefined && <span className="mr-1.5 font-semibold tabular-nums">{number}</span>}{title}</span>
            {caption && <span className="ml-2">{caption}</span>}
          </p>
          <PictureZoomControlBlock zoom={zoom} />
          <IconButtonBlock icon={X} label="Close" size="sm" onClick={onClose} />
        </div>
      </div>
    </OverlaySurfaceBlock>
  )
}
