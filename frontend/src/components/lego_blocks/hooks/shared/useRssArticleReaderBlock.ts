import { useCallback, useEffect, useRef, useState } from 'react'
import { rssLinkPaywalledBlock, type RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssItemHasFeedTextBlock } from '@/services/lego_blocks/units/rssFeedTextBlock'
import { forgetSiteCheckBlock, rememberSiteCheckBlock, siteAsksForCheckBlock } from '@/services/lego_blocks/units/siteCheckMemoryBlock'
import { loadReaderViewOrch, readerViewAvailableOrch } from '@/services/orchestrators/rssReaderViewOrch'

/**
 * Whether an open article stands as clean text or as the site's own page.
 *
 * Native: the site opens by default (it has the pictures); R or the book
 * button switches to the reader view, clean text pulled from the page on
 * first use. Articles whose text came from the library or a feed behind a
 * paywall open in the reader view, since their site would only show the wall.
 */
export function useRssArticleReaderBlock({ item, native, onItemUpdate }: {
  item: RssFeedItemBlock
  native: boolean
  onItemUpdate: (updated: RssFeedItemBlock) => void
}) {
  const opensAsText = () => native && Boolean(item.textInCache) && (!item.link || rssLinkPaywalledBlock(item.link))
  const [readerOn, setReaderOn] = useState(opensAsText)
  // The site answers with a "verify you are human" check that does not finish in
  // here: the story is shown as text instead, at once for the site's next ones.
  const [checkText, setCheckText] = useState(() => siteAsksForCheckBlock(item.link))
  const [preparingReader, setPreparingReader] = useState(false)
  const [readerNote, setReaderNote] = useState<string | null>(null)
  const [hasFailed, setHasFailed] = useState(false)
  // The text can take ten seconds: what was marked meanwhile is in the article as it is then
  const now = useRef({ item, onItemUpdate })
  now.current = { item, onItemUpdate }
  // The view stays from article to article: what belongs to one is set anew while drawing the next
  const [shownItemId, setShownItemId] = useState(item.id)
  if (shownItemId !== item.id) {
    setShownItemId(item.id)
    setReaderOn(opensAsText())
    setCheckText(siteAsksForCheckBlock(item.link))
    setPreparingReader(false)
    setReaderNote(null)
    setHasFailed(false)
  }

  // Text that came with the feed is read as it is, and never marked `textInCache`
  // (that mark is for a page's whole article, kept by the reader view or a tool).
  const hasText = Boolean(item.textInCache) || rssItemHasFeedTextBlock(item)
  useEffect(() => {
    if (!((native && readerOn) || checkText) || hasText) {
      setPreparingReader(false)
      return
    }
    if (!readerViewAvailableOrch(item)) {
      if (checkText) return // the feed's teaser stands, with the line above it
      setReaderOn(false)
      setReaderNote('No reader view for this page.')
      return
    }
    let cancelled = false
    setPreparingReader(true)
    setReaderNote(null)
    setHasFailed(false)
    void loadReaderViewOrch(item).then((withText) => {
      if (cancelled) return
      setPreparingReader(false)
      if (withText) {
        now.current.onItemUpdate({ ...now.current.item, description: withText.description, textInCache: true })
        return
      }
      setHasFailed(true)
      if (checkText) return
      setReaderOn(false)
      setReaderNote(readerViewAvailableOrch(item) ? 'The page could not be read just now.' : 'No reader view for this page.')
    })
    return () => { cancelled = true }
    // One attempt per switch; a change of the article's text is what ends it
  }, [item.id, native, readerOn, checkText]) // eslint-disable-line react-hooks/exhaustive-deps

  const isOn = readerOn || checkText
  const showPage = useCallback(() => {
    setReaderNote(null)
    setCheckText(false)
    setReaderOn(false)
  }, [])
  const toggle = useCallback(() => {
    if (isOn) return showPage()
    setReaderNote(null)
    setReaderOn(true)
  }, [isOn, showPage])
  const onCheckUnfinished = useCallback(() => {
    rememberSiteCheckBlock(item.link)
    setCheckText(true)
  }, [item.link])
  const onPageLoaded = useCallback(() => { forgetSiteCheckBlock(item.link) }, [item.link])

  return {
    /** Asked for, by the person or because of the site's check. */
    isOn,
    /** There is a reader view to switch to and from. */
    isPossible: hasText || readerViewAvailableOrch(item) || checkText,
    // Known while drawing, so the teaser never flashes before the page's text is asked for
    isPreparing: preparingReader || (checkText && !hasText && !hasFailed && readerViewAvailableOrch(item)),
    isTextShown: checkText || (native ? readerOn && hasText : Boolean(item.textInCache)),
    isForCheck: checkText,
    hasText,
    note: readerNote,
    toggle,
    showPage,
    onCheckUnfinished,
    onPageLoaded,
  }
}
