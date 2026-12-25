import { useEffect, type RefObject } from 'react'

/** A canvas holds its picture for as long as something knows it, and libraries, closures and React's own second copy
 *  of a component do after it left the page. Without a size it holds nothing. */
export function letPictureGoBlock(canvas: HTMLCanvasElement | null | undefined): void {
  if (canvas) { canvas.width = 0; canvas.height = 0 }
}

/** Every canvas in the box of `ref` gives its picture back once the box has left the page for good
 *  (React's strict mode ends and begins an effect with the box still there). */
export function useLetPicturesGoBlock(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const box = ref.current
    return () => {
      setTimeout(() => { if (box && !box.isConnected) box.querySelectorAll('canvas').forEach(letPictureGoBlock) }, 0)
    }
  }, [ref])
}
