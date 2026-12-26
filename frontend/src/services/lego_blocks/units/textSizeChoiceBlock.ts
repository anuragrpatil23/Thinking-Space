import { STORAGE_KEYS, getStorageItem, removeStorageItemBlock, setStorageItem } from './storageKeyBlock'
import { setTextGrowthBlock, textGrowthBlock, USUAL_BODY_SIZE_BLOCK } from './systemTextSizeBlock'

// The size of the app's text, chosen in Settings → Appearance and kept per device. Said in the same points as the size an
// iPhone's own Settings has, so both follow one set of rules: what grows, how far, and never a zoom (themes/text-size.css).
// With nothing chosen an iPhone and an iPad follow their own Settings (useSystemTextSizeBlock), and everything else is at the usual size.

export type TextSizeChoiceBlock = 'device' | 'small' | 'default' | 'large' | 'larger' | 'largest'

export const TEXT_SIZES_BLOCK: ReadonlyArray<{ id: Exclude<TextSizeChoiceBlock, 'device'>; label: string; points: number }> = [
  { id: 'small', label: 'Small', points: 15 },
  { id: 'default', label: 'Default', points: USUAL_BODY_SIZE_BLOCK },
  { id: 'large', label: 'Large', points: 20 },
  { id: 'larger', label: 'Larger', points: 23 },
  // The largest that keeps every row its shape: from 1.6 times on, what stood side by side goes under one another.
  { id: 'largest', label: 'Largest', points: 26 },
]

const GROWTHS = ['read', 'text', 'small', 'title', 'ease'] as const
/** What the device's own Settings say; the usual size where there are none. */
let devicePoints = USUAL_BODY_SIZE_BLOCK

export const readTextSizeBlock = (): TextSizeChoiceBlock => TEXT_SIZES_BLOCK.find(({ id }) => id === getStorageItem(STORAGE_KEYS.textSize))?.id ?? 'device'

/** Tells the style sheet, and what it cannot reach. At the usual size nothing at all is set. */
function show(): void {
  const choice = readTextSizeBlock()
  const growth = textGrowthBlock(TEXT_SIZES_BLOCK.find(({ id }) => id === choice)?.points ?? devicePoints)
  const root = document.documentElement
  if (growth.size === 'usual') {
    delete root.dataset.ltmText
    GROWTHS.forEach(name => root.style.removeProperty(`--grow-${name}`))
  } else {
    root.dataset.ltmText = growth.size
    GROWTHS.forEach(name => root.style.setProperty(`--grow-${name}`, String(growth[name])))
  }
  setTextGrowthBlock(growth)
}

export function setTextSizeBlock(choice: TextSizeChoiceBlock): void {
  if (choice === 'device') removeStorageItemBlock(STORAGE_KEYS.textSize)
  else setStorageItem(STORAGE_KEYS.textSize, choice)
  show()
}

export function setDeviceTextPointsBlock(points: number): void {
  devicePoints = points
  show()
}

/** Before the window is first drawn, so that nothing jumps. Gives back what stops it. */
export function startTextSizeBlock(): () => void {
  show()
  // Another window was given another size
  const follow = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEYS.textSize) show()
  }
  window.addEventListener('storage', follow)
  return () => window.removeEventListener('storage', follow)
}
