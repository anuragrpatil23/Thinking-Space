import { Suspense, useEffect, useState, type ComponentProps } from 'react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'

const SlideOver = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/ChainTranscriptSlideOverBlock'))

/** The transcript over the page, for a page that loads at the start: its code, with all of markdown, comes with the first one opened. */
export default function ChainTranscriptSlideOverLazyBlock(props: ComponentProps<typeof SlideOver>) {
  const [wasOpened, setWasOpened] = useState(false)
  const isOpen = props.chain !== null
  useEffect(() => { if (isOpen) setWasOpened(true) }, [isOpen])
  // It stays once opened, so that it closes as it always did.
  return (isOpen || wasOpened) && <Suspense fallback={null}><SlideOver {...props} /></Suspense>
}
