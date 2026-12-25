import { useEffect, useRef } from 'react'

/** The class under which bars slide to a new choice. Not while the picture changes its width: then they follow at once. */
export function useScienceMovesBlock(width: number): string | undefined {
  const was = useRef(width)
  const isResized = was.current !== width
  useEffect(() => { was.current = width }, [width])
  return isResized ? undefined : 'science-moving'
}
