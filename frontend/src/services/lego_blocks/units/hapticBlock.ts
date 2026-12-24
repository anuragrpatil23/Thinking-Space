// What a finger feels, in the system's own three kinds and only where the system's apps have them: a box
// ticked, something deleted, a hold that opened a menu. It answers a finger, so nothing calls it from a
// timer, a load or a sync, and only the iPhone does anything with it (an iPad has no motor for it).
import { Capacitor, registerPlugin } from '@capacitor/core'

export type HapticBlock = 'tick' | 'delete' | 'hold'

const TopChrome = registerPlugin<{ haptic(options: { kind: HapticBlock }): Promise<void> }>('TopChrome')

export function hapticBlock(kind: HapticBlock): void {
  if (!Capacitor.isNativePlatform()) return
  // An installed shell older than this page does not know it: then nothing is felt.
  void TopChrome.haptic({ kind }).catch(() => undefined)
}

const TICKED = 'input[type="checkbox"], [role="checkbox"], [role="switch"]'

/** Every checkbox and switch there is, also one a screen makes itself: one listener for the app. */
export function startTickHapticsBlock(): void {
  if (!Capacitor.isNativePlatform()) return
  document.addEventListener('click', (event) => {
    const box = event.isTrusted && event.target instanceof Element ? event.target.closest(TICKED) : null
    if (box && !box.matches(':disabled, [aria-disabled="true"]')) hapticBlock('tick')
  }, true)
}
