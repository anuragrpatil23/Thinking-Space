import { useCallback, useState, type RefObject } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { View } from '@/vendor/foliate-js/view.js'

/** The ways back from links, contents jumps and finds, newest last. */
export function useEpubBackPlacesBlock({ viewRef, place, getFraction }: {
  viewRef: RefObject<View | null>
  place: EpubReadingPlaceBlock
  getFraction: () => number
}) {
  const [places, setPlaces] = useState<readonly { cfi: string; percent: number }[]>([])

  /** Called before a jump: keeps where the reader is now. */
  const rememberPlace = useCallback(() => {
    place.touch()
    const cfi = (viewRef.current as unknown as { lastLocation?: { cfi?: string } } | null)?.lastLocation?.cfi
    if (cfi) setPlaces((all) => [...all, { cfi, percent: Math.round(getFraction() * 100) }])
  }, [getFraction, place, viewRef])

  const forgetPlaces = useCallback(() => setPlaces([]), [])
  const last = places.length > 0 ? places[places.length - 1] : null
  const goBack = () => {
    if (!last) return
    void viewRef.current?.goTo(last.cfi)
    setPlaces(places.slice(0, -1))
  }
  return { backPercent: last?.percent ?? null, rememberPlace, forgetPlaces, goBack }
}
