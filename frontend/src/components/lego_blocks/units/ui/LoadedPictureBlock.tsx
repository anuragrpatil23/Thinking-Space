import { useEffect, useRef, useState, type ReactNode } from 'react'
import InertHtmlFrameBlock from '@/components/lego_blocks/units/InertHtmlFrameBlock'
import { PictureViewerBlock, ViewerFrameBlock } from './PictureViewerBlock'

/** What InertHtmlFrameBlock lays a page out at, so that it is not scaled a second time. */
const PAGE_WIDTH = 980
const WAITING_LOOK = 'block bg-muted px-3 py-8 text-center text-body text-muted-foreground'

interface Loaded {
  /** Another picture has another key. */
  pictureKey: string
  /** Gives an address for an `<img>`; it is asked once for each key. */
  read: () => Promise<string>
  /** What it shows, for who cannot see it. */
  alt: string
}

/** A picture that is read when it comes on the page, as wide as its place. It says so while it loads, and why when it cannot be shown. */
export function LoadedPictureBlock({ pictureKey, read, alt, className = 'block w-full', isSmall = false }: Loaded & { className?: string; /** No room for words: a pale fill stands for it, and says why when pointed at. */ isSmall?: boolean }) {
  const [state, setState] = useState<{ address?: string; problem?: string } | null>(null)
  const reader = useRef(read)
  reader.current = read
  useEffect(() => {
    let isCurrent = true
    reader.current()
      .then(address => ({ address }), (cause: unknown) => ({ problem: cause instanceof Error ? cause.message : String(cause) }))
      .then((next) => { if (isCurrent) setState(next) })
    return () => { isCurrent = false }
  }, [pictureKey])
  // The last picture stays until the next has come, so the page does not jump.
  if (state?.address) return <img src={state.address} alt={alt} className={className} />
  if (isSmall) return <span role="img" aria-label={state?.problem ?? alt} title={state?.problem} className="block h-full w-full bg-muted" />
  return <span className={WAITING_LOOK}>{state?.problem ?? 'Loading…'}</span>
}

/** A picture at a size to read by, whole, its height kept to `maxHeight`; a click opens it over the window, where it zooms. */
export function OpeningPictureBlock({ title, maxHeight = 360, ...picture }: Loaded & { title: string; maxHeight?: number }) {
  return (
    <OpeningBlock title={title} maxHeight={maxHeight} large={onClose => <PictureViewerBlock {...picture} title={title} onClose={onClose} />}>
      <LoadedPictureBlock {...picture} className="block h-auto max-h-[var(--picture-height)] w-auto max-w-full" />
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
  const reader = useRef(read)
  useEffect(() => {
    let isCurrent = true
    reader.current()
      .then(html => ({ html }), (cause: unknown) => ({ problem: cause instanceof Error ? cause.message : String(cause) }))
      .then((next) => { if (isCurrent) setState(next) })
    return () => { isCurrent = false }
  }, [])
  if (state?.html !== undefined) return <InertHtmlFrameBlock html={state.html} title={title} maxHeight={maxHeight} />
  return <span className={WAITING_LOOK}>{state?.problem ?? 'Loading…'}</span>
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
