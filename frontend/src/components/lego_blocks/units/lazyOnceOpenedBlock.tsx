import { Suspense, useEffect, useState, type ComponentType } from 'react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'

/**
 * A panel that stands closed in a page: its code comes when it is first opened, and from then on it stays mounted,
 * so that it closes as it always did and keeps what was chosen in it.
 */
export function lazyOnceOpenedBlock<P extends object>(load: () => Promise<{ default: ComponentType<P> }>, isOpenWith: (props: P) => boolean): ComponentType<P> {
  const Panel = preloadableLazyBlock(load) as unknown as ComponentType<P>
  return function OnceOpened(props: P) {
    const [wasOpened, setWasOpened] = useState(false)
    const isOpen = isOpenWith(props)
    useEffect(() => { if (isOpen) setWasOpened(true) }, [isOpen])
    return isOpen || wasOpened ? <Suspense fallback={null}><Panel {...props} /></Suspense> : null
  }
}
