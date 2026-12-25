import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNearScreenBlock } from '@/components/lego_blocks/hooks/units/useNearScreenBlock'
import InertHtmlFrameBlock from '@/components/lego_blocks/units/InertHtmlFrameBlock'
import { base64ToBytesBlock } from '@/services/lego_blocks/units/byteEncodingBlock'
import { smallPictureBlock } from '@/services/lego_blocks/units/smallPictureBlock'
import { PictureViewerBlock, ViewerFrameBlock } from './PictureViewerBlock'

/** What InertHtmlFrameBlock lays a page out at, so that it is not scaled a second time. */
const PAGE_WIDTH = 980
/** As tall as a picture where a height is known: a thin line for each would bring them all near the screen at once. */
const WAITING_LOOK = 'block min-h-[var(--picture-height,0px)] bg-muted px-3 py-8 text-center text-body text-muted-foreground'

interface Loaded {
  /** Another picture has another key. */
  pictureKey: string
  /** Gives an address for an `<img>`; it is asked once for each key. */
  read: () => Promise<string>
  /** What it shows, for who cannot see it. */
  alt: string
}

/** A picture given as one long text (`data:`), as a file: the text is a third larger and stays in the page's memory. No larger than `maxHeight` needs. Null for any other address. */
async function fileOf(address: string, maxHeight?: number): Promise<Blob | null> {
  const [, type, base64] = /^data:([\w/+.-]+);base64,([\s\S]+)$/.exec(address) ?? []
  const bytes = base64 && base64ToBytesBlock(base64)
  if (!bytes) return null
  const file = new Blob([bytes as BlobPart], { type })
  return maxHeight ? smallPictureBlock(file, (_width, height) => (maxHeight * Math.ceil(window.devicePixelRatio)) / height) : file
}

/** A picture that is read when it comes near the screen, as wide as its place. It says so while it loads, and why when it cannot be shown. */
export function LoadedPictureBlock({ pictureKey, read, alt, className = 'block w-full', isSmall = false, maxHeight }: Loaded & { /** It is shown no taller than this, so no more of it is kept. */ maxHeight?: number; className?: string; /** No room for words: a pale fill stands for it, and says why when pointed at. */ isSmall?: boolean }) {
  const [state, setState] = useState<{ address?: string; isOwn?: boolean; problem?: string } | null>(null)
  const { isNear, watch } = useNearScreenBlock()
  const reader = useRef(read)
  reader.current = read
  useEffect(() => {
    if (!isNear) return
    let isCurrent = true
    reader.current()
      .then(async (address) => {
        const file = await fileOf(address, maxHeight)
        if (isCurrent) setState(file ? { address: URL.createObjectURL(file), isOwn: true } : { address })
      })
      .catch((cause: unknown) => { if (isCurrent) setState({ problem: cause instanceof Error ? cause.message : String(cause) }) })
    return () => { isCurrent = false }
  }, [pictureKey, isNear, maxHeight])
  // Let go once another is shown, or none.
  useEffect(() => () => { if (state?.isOwn && state.address) URL.revokeObjectURL(state.address) }, [state])
  // The last picture stays until the next has come, so the page does not jump.
  if (state?.address) return <img src={state.address} alt={alt} className={className} />
  if (isSmall) return <span ref={watch} role="img" aria-label={state?.problem ?? alt} title={state?.problem} className="block h-full w-full bg-muted" />
  return <span ref={watch} className={WAITING_LOOK}>{state?.problem ?? 'Loading…'}</span>
}

/** A picture at a size to read by, whole, its height kept to `maxHeight`; a click opens it over the window, where it zooms. */
export function OpeningPictureBlock({ title, maxHeight = 360, ...picture }: Loaded & { title: string; maxHeight?: number }) {
  return (
    <OpeningBlock title={title} maxHeight={maxHeight} large={onClose => <PictureViewerBlock {...picture} title={title} onClose={onClose} />}>
      <LoadedPictureBlock {...picture} maxHeight={maxHeight} className="block h-auto max-h-[var(--picture-height)] w-auto max-w-full" />
    </OpeningBlock>
  )
}

/** An HTML page as a still picture: none of its scripts run and nothing in it can be pressed. Cut off at `maxHeight`; a click opens it over the window, whole, where it zooms. */
export function OpeningPageBlock({ pageKey, read, title, maxHeight = 360 }: { pageKey: string; read: () => Promise<string>; title: string; maxHeight?: number }) {
  return (
    <OpeningBlock
      title={title}
      maxHeight={maxHeight}
      isWide
      large={onClose => (
        <ViewerFrameBlock title={title} onClose={onClose} starts="width">
          <div className="ltm-picture" style={{ width: PAGE_WIDTH }}><StillPageBlock key={pageKey} read={read} title={title} /></div>
        </ViewerFrameBlock>
      )}
    >
      <StillPageBlock key={pageKey} read={read} title={title} maxHeight={maxHeight} />
    </OpeningBlock>
  )
}

function StillPageBlock({ read, title, maxHeight }: { read: () => Promise<string>; title: string; maxHeight?: number }) {
  const [state, setState] = useState<{ html?: string; problem?: string } | null>(null)
  const { isNear, watch } = useNearScreenBlock()
  const reader = useRef(read)
  useEffect(() => {
    if (!isNear) return
    let isCurrent = true
    reader.current()
      .then(html => ({ html }), (cause: unknown) => ({ problem: cause instanceof Error ? cause.message : String(cause) }))
      .then((next) => { if (isCurrent) setState(next) })
    return () => { isCurrent = false }
  }, [isNear])
  if (state?.html !== undefined) return <InertHtmlFrameBlock html={state.html} title={title} maxHeight={maxHeight} />
  return <span ref={watch} className={WAITING_LOOK}>{state?.problem ?? 'Loading…'}</span>
}

/** What is shown is the button that opens it large. */
function OpeningBlock({ title, maxHeight, isWide = false, large, children }: { title: string; maxHeight: number; isWide?: boolean; large: (onClose: () => void) => ReactNode; children: ReactNode }) {
  const [isLarge, setLarge] = useState(false)
  return (
    <>
      {/* The whole picture opens it; no shared button has this shape. */}
      <button type="button" aria-label={`Make ${title} large`} onClick={() => setLarge(true)} style={{ ['--picture-height' as string]: `${maxHeight}px` }} className={`block max-w-full overflow-hidden rounded-lg text-left outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring ${isWide ? 'w-full' : 'w-fit'}`}>
        {children}
      </button>
      {isLarge && large(() => setLarge(false))}
    </>
  )
}
