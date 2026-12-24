import { useCallback, useEffect, useState } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { claimPageTopInsetBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'
import { nextRssViewModeBlock, type RssViewModeBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { dispatchTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

/**
 * How the feed panel shows its articles (list, cards or reels), remembered on this device, and the whole
 * screen the reels take on an iPhone. `phone`: the iPhone's own list, which keeps a choice of its own.
 */
export function useRssPanelViewBlock({ phone, articleOpen }: { phone: boolean; articleOpen: boolean }) {
  const { layout } = useUILayoutBlock()
  // This is intentionally device-local: iPhone gets the spacious timeline by
  // default without changing a desktop user's compact explorer preference.
  // The iPhone keeps its own: its list is the dense one (List), the iPad's the timeline
  const viewKey = phone ? 'ltm-rss-phone-view' : 'ltm-rss-view-mode'
  const [viewMode, setViewMode] = useState<RssViewModeBlock>(() => {
    try {
      const saved = localStorage.getItem(viewKey)
      if (saved === 'compact' || saved === 'timeline' || saved === 'reels') return saved
    } catch { /* storage is optional */ }
    return layout.surface === 'capacitor-ios' && !phone ? 'timeline' : 'compact'
  })
  // Reels is a full-viewport deck, so it only makes sense where the viewport is
  // the whole screen. On desktop the toggle skips it rather than offering a
  // mode that would render one article inside a sidebar.
  const reelsAvailable = layout.surface === 'capacitor-ios'
  const routeActive = useRouteActivityBlock()
  const chooseViewMode = useCallback((next: RssViewModeBlock) => {
    setViewMode(next)
    try { localStorage.setItem(viewKey, next) } catch { /* optional */ }
  }, [viewKey])

  // Cycles compact -> timeline -> reels -> compact, so one button reaches every
  // mode on a phone where there is no room for a segmented control.
  const cycleViewMode = useCallback(() => {
    chooseViewMode(nextRssViewModeBlock(viewMode, reelsAvailable))
  }, [viewMode, reelsAvailable, chooseViewMode])

  useEffect(() => {
    if (viewMode === 'reels' && !reelsAvailable) setViewMode('timeline')
  }, [viewMode, reelsAvailable])
  // On the iPhone the deck is the whole screen, clock included: the panel's
  // own bar and the shell's reserved strip under the status bar read as a
  // white band above the photos. The deck floats the bar's controls instead.
  const reelsFullBleed = viewMode === 'reels' && reelsAvailable && layout.mode === 'phone'
  const reelsOnScreen = reelsFullBleed && routeActive && !articleOpen
  useEffect(() => {
    // TEMP: why the deck drops out of full-screen ("half white frames").
    console.info(`[reels] full-screen ${reelsOnScreen ? 'on' : 'off'} · view=${viewMode} mode=${layout.mode} route=${routeActive} article=${articleOpen}`)
  }, [reelsOnScreen, viewMode, layout.mode, routeActive, articleOpen])
  useEffect(() => {
    if (!reelsOnScreen) return
    const releaseInset = claimPageTopInsetBlock('flush')
    dispatchTopChromeAppearanceBlock({ dark: true })
    return () => {
      releaseInset()
      dispatchTopChromeAppearanceBlock({ dark: false })
    }
  }, [reelsOnScreen])

  /** `setViewMode` changes the view for now; `chooseViewMode` is the person's choice, and is remembered. */
  return { viewMode, setViewMode, chooseViewMode, cycleViewMode, reelsAvailable, reelsFullBleed }
}
