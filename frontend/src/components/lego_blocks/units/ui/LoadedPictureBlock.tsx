import { useEffect, useRef, useState } from 'react'
import { Button } from './button'
import { DialogBlock } from './DialogBlock'

const LARGE_PX = 1500

interface Loaded {
  /** Another picture has another key. */
  pictureKey: string
  /** Gives an address for an `<img>`; it is asked once for each key. */
  read: () => Promise<string>
  /** What it shows, for who cannot see it. */
  alt: string
}

/** A picture that is read when it comes on the page, as wide as its place. It says so while it loads, and why when it cannot be shown. */
export function LoadedPictureBlock({ pictureKey, read, alt, className = 'block w-full' }: Loaded & { className?: string }) {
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
  return <span className="block bg-muted px-3 py-8 text-center text-body text-muted-foreground">{state?.problem ?? 'Loading…'}</span>
}

/** A picture at a size to read by, whole, its height kept to `maxHeight`; a click makes it large. */
export function OpeningPictureBlock({ title, maxHeight = 360, ...picture }: Loaded & { title: string; maxHeight?: number }) {
  const [isLarge, setLarge] = useState(false)
  return (
    <>
      {/* The whole picture opens it; no shared button has this shape. */}
      <button type="button" aria-label={`Make ${title} large`} onClick={() => setLarge(true)} style={{ ['--picture-height' as string]: `${maxHeight}px` }} className="block max-w-full overflow-hidden rounded-lg text-left outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring">
        <LoadedPictureBlock {...picture} className="block h-auto max-h-[var(--picture-height)] w-auto max-w-full" />
      </button>
      {isLarge && (
        <DialogBlock title={title} width={LARGE_PX} onClose={() => setLarge(false)} footer={<Button onClick={() => setLarge(false)}>Close</Button>}>
          <LoadedPictureBlock {...picture} />
        </DialogBlock>
      )}
    </>
  )
}
