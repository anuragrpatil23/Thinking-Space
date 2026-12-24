/**
 * Lets a page tell the native shell that what stands under the status bar is dark (Home's night sky,
 * the reels' photos), so that the clock, the bars, the drawer and the keyboard go dark with it.
 *
 * A claim, not a switch: places stay loaded while another is in front, and two pages change in the
 * same moment. Dark is what somebody holds; a page lets go while it is hidden (`useDarkTopBlock`).
 */

export const TOP_CHROME_APPEARANCE_EVENT_BLOCK = 'ltm-top-chrome-appearance'

export interface TopChromeAppearanceStateBlock {
  /** True when the content under the status bar is dark. */
  dark: boolean
}

const claims = new Set<symbol>()

function tell(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TOP_CHROME_APPEARANCE_EVENT_BLOCK, { detail: getTopChromeAppearanceBlock() }))
}

/** Dark until the returned function is called. */
export function claimDarkTopBlock(): () => void {
  const claim = Symbol('dark top')
  claims.add(claim)
  tell()
  return () => { if (claims.delete(claim)) tell() }
}

/** Snapshot for subscribers that mount after the page already claimed. */
export function getTopChromeAppearanceBlock(): TopChromeAppearanceStateBlock {
  return { dark: claims.size > 0 }
}
