import { useCallback, useState, type RefObject } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { View } from '@/vendor/foliate-js/view.js'

/** The ways back from links, contents jumps and finds, newest last. */
export function useEpubBackPlacesBlock({ viewRef, place, getPageLabel }: {
  viewRef: RefObject<View | null>
  place: EpubReadingPlaceBlock
  getPageLabel: () => string
}) {
  const [places, setPlaces] = useState<readonly { cfi: string; page: string }[]>([])

  /** Called before a jump: keeps where the reader is now. */
  const rememberPlace = useCallback(() => {
    place.touch()
    const cfi = (viewRef.current as unknown as { lastLocation?: { cfi?: string } } | null)?.lastLocation?.cfi
    if (cfi) setPlaces((all) => [...all, { cfi, page: getPageLabel() }])
  }, [getPageLabel, place, viewRef])

  const forgetPlaces = useCallback(() => setPlaces([]), [])
  const last = places.length > 0 ? places[places.length - 1] : null
  const goBack = () => {
    if (!last) return
    void viewRef.current?.goTo(last.cfi)
    setPlaces(places.slice(0, -1))
  }
  return { backPage: last?.page ?? null, rememberPlace, forgetPlaces, goBack }
}
