import { useEffect, useState } from 'react'
import { onPageTopChangedBlock, readPageTopColorBlock } from '@/services/lego_blocks/units/pageTopColorBlock'

/** A sheet slides in for 340 ms, and a page's colours cross over in about as long. */
const SETTLED_MS = 420

/**
 * The colour under the clock while `active`: read once what changed is drawn, and again when it has
 * come to rest. `sign` is anything that changes when the page there may be another one. No timer runs
 * on: two readings for each change.
 */
export function usePageTopColorBlock(active: boolean, sign: string, onPicture = false): string | undefined {
  const [color, setColor] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (!active) {
      setColor(undefined)
      return
    }
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = () => setColor(readPageTopColorBlock(onPicture))
    const readSoon = () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(read) })
      timer = setTimeout(read, SETTLED_MS)
    }
    readSoon()
    const stop = onPageTopChangedBlock(readSoon)
    return () => {
      stop()
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [active, sign, onPicture])
  return color
}
