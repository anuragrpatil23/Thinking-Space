import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import type { ReadyPictureBlock } from '@/components/lego_blocks/hooks/shared/useReadyPictureBlock'
import type { PictureZoomBlock } from '@/components/lego_blocks/hooks/shared/usePictureZoomBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { copyPictureToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { cn } from '@/lib/utils'
import '@/themes/pictures.css'

const SAID_MS = 2_000

/** The room a picture is looked at in: `zoom` moves what is inside. `onBeside` is a click next to the picture. */
export function PictureStageBlock({ zoom, onBeside, className, children }: { zoom: PictureZoomBlock; onBeside?: () => void; className?: string; children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const hold = useHoldForMenuBlock()
  useEffect(() => {
    if (!said) return
    const timer = window.setTimeout(() => setSaid(null), SAID_MS)
    return () => window.clearTimeout(timer)
  }, [said])
  const image = () => zoom.picture.current?.querySelector('img')
  const isOnPicture = (event: MouseEvent) => event.target instanceof Node && !!zoom.picture.current?.contains(event.target)
  const copy = () => {
    const picture = image()
    if (!picture) return
    copyPictureToClipboardBlock(picture).then(() => setSaid('Copied'), (cause: unknown) => setSaid(cause instanceof Error ? cause.message : String(cause)))
  }
  return (
    <div
      {...hold}
      ref={zoom.room}
      className={cn('relative min-h-0 select-none touch-none overflow-hidden', className)}
      onClick={(event) => { if (event.target === event.currentTarget && !zoom.wasMoved()) onBeside?.() }}
      onContextMenu={(event) => {
        if (zoom.isStill || !image() || !isOnPicture(event)) return
        event.preventDefault()
        event.stopPropagation()
        setMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      <div ref={zoom.picture} className="absolute left-0 top-0 w-max origin-top-left">{children}</div>
      {!zoom.isStill && <HoldActionsBlock of="this picture" on={image} className="absolute bottom-3 right-3 bg-card" />}
      {said && <p role="status" className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-press bg-ink px-3 py-1 text-label text-ink-foreground">{said}</p>}
      {menu && <ContextMenuBlock position={menu} onClose={() => setMenu(null)} entries={[{ key: 'copy', label: 'Copy picture', onClick: copy }]} />}
    </div>
  )
}

/** The picture itself, for inside the room. */
export function StagedPictureBlock({ picture, alt }: { picture: ReadyPictureBlock; alt: string }) {
  return (
    <div className="ltm-picture">
      <img src={picture.address} alt={alt} draggable={false} className="block max-w-none" style={{ width: picture.width || undefined, height: picture.height || undefined }} />
    </div>
  )
}

/** Zooming for who has only a mouse; fingers pinch, so a touch screen has none. The number goes back to fitted. */
export function PictureZoomControlBlock({ zoom, className }: { zoom: PictureZoomBlock; className?: string }) {
  if (zoom.isStill) return null
  return (
    <div role="group" aria-label="Zoom" className={cn('flex shrink-0 items-center [@media(pointer:coarse)]:hidden', className)}>
      <IconButtonBlock icon={Minus} label="Zoom out" size="sm" disabled={!zoom.canShrink} onClick={zoom.smaller} />
      <Button variant="link" size="sm" aria-label={`${zoom.percent}% of its real size, fit it again`} onClick={zoom.fit} className="w-11 tabular-nums text-muted-foreground">{zoom.percent}%</Button>
      <IconButtonBlock icon={Plus} label="Zoom in" size="sm" disabled={!zoom.canGrow} onClick={zoom.larger} />
    </div>
  )
}
