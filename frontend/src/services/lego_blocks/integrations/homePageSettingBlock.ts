import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Which page Home opens: the dashboard (stacked tiles) or the canvas (a board with the AI
// activity panel in its centre tile). "auto" keeps the default for the device: the canvas in
// the Mac app, the dashboard on the web, iPhone and iPad. Chosen in Settings → Home; kept per
// device, because the right home differs between a laptop and a phone.

export type HomePageChoiceBlock = 'auto' | 'dashboard' | 'canvas'

export const HOME_PAGE_CHOICES_BLOCK: ReadonlyArray<{ id: HomePageChoiceBlock; label: string }> = [
  { id: 'auto', label: 'Automatic' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'canvas', label: 'Canvas' },
]

export const HOME_PAGE_CHANGED_EVENT_BLOCK = 'thinkingspace:home-page-changed'

export function readHomePageChoiceBlock(): HomePageChoiceBlock {
  const stored = getStorageItem(STORAGE_KEYS.homePageChoice)
  return stored === 'dashboard' || stored === 'canvas' ? stored : 'auto'
}

export function setHomePageChoiceBlock(choice: HomePageChoiceBlock): void {
  setStorageItem(STORAGE_KEYS.homePageChoice, choice)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(HOME_PAGE_CHANGED_EVENT_BLOCK))
}

/** Whether Home opens the canvas, for a choice and the device the app runs on. */
export function homeIsCanvasBlock(choice: HomePageChoiceBlock, onMacApp: boolean = isElectron()): boolean {
  return choice === 'auto' ? onMacApp : choice === 'canvas'
}
