import { useEffect, useState, type RefObject } from 'react'
import { PAGE_BAR_HEIGHT_BLOCK, headingWordsBlock, scrollerOfBlock, watchPassedBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'

const plain = (words: string) => words.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * Whether a note's own first heading, saying the same as its name, is on the screen under its header: the name need
 * not stand there twice. True until that heading has gone under the header. Nothing runs while the note scrolls.
 */
export function useNameSaidBelowBlock(header: RefObject<Element>, name: string, active: boolean): boolean {
  const [isSaid, setIsSaid] = useState(false)
  useEffect(() => {
    setIsSaid(false)
    const scroller = active ? scrollerOfBlock(header.current) : null
    if (!scroller) return
    let watcher: IntersectionObserver | null = null
    const look = () => {
      const first = scroller.querySelector('.prose')?.firstElementChild
      if (!first) return false
      const heading = first.matches('h1') ? first : first.querySelector(':scope > h1:first-child')
      if (heading && plain(headingWordsBlock(heading)) === plain(name)) {
        setIsSaid(true)
        watcher = watchPassedBlock(scroller, (_heading, passed) => setIsSaid(!passed), PAGE_BAR_HEIGHT_BLOCK)
        watcher?.observe(heading)
      }
      return true
    }
    if (look()) return () => watcher?.disconnect()
    // Until the note is drawn, and no longer.
    const drawn = new MutationObserver(() => { if (look()) drawn.disconnect() })
    drawn.observe(scroller, { childList: true, subtree: true })
    return () => {
      drawn.disconnect()
      watcher?.disconnect()
    }
  }, [active, header, name])
  return isSaid
}
