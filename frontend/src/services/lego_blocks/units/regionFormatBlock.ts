import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// How dates and numbers are written: the device's own region ("auto"), or one the person chose in
// Settings → Appearance, because a computer's region is often not the person's (a laptop set to US
// English, a person who writes 10/12/2026 for the tenth of December and 12,34,567.50).
// The kit's formatters, calendars and boards ask appLocaleBlock(). In the desktop app the choice
// is also handed to Chromium at launch, which is the only way its date pickers follow it.

export type RegionFormatChoiceBlock = 'auto' | string

export const REGION_FORMAT_CHOICES_BLOCK: ReadonlyArray<{ id: RegionFormatChoiceBlock; label: string; example: string }> = [
  { id: 'auto', label: 'This device', example: '' },
  { id: 'en-IN', label: 'India', example: '10/12/2026 · 12,34,567.5' },
  { id: 'en-GB', label: 'United Kingdom', example: '10/12/2026 · 1,234,567.5' },
  { id: 'en-US', label: 'United States', example: '12/10/2026 · 1,234,567.5' },
  { id: 'en-AU', label: 'Australia', example: '10/12/2026 · 1,234,567.5' },
  { id: 'en-CA', label: 'Canada', example: '2026-12-10 · 1,234,567.5' },
  { id: 'de-DE', label: 'Germany', example: '10.12.2026 · 1.234.567,5' },
  { id: 'fr-FR', label: 'France', example: '10/12/2026 · 1 234 567,5' },
]

export const REGION_FORMAT_CHANGED_EVENT_BLOCK = 'thinkingspace:region-format-changed'

let held: RegionFormatChoiceBlock | null = null

// Another window chose: this one reads it again.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === STORAGE_KEYS.regionFormat) held = null
  })
}

export function readRegionFormatBlock(): RegionFormatChoiceBlock {
  if (held !== null) return held
  const stored = getStorageItem(STORAGE_KEYS.regionFormat)
  held = stored && REGION_FORMAT_CHOICES_BLOCK.some(choice => choice.id === stored) ? stored : 'auto'
  return held
}

/** The locale to format with, or undefined for the device's own. */
export function appLocaleBlock(): string | undefined {
  const choice = readRegionFormatBlock()
  return choice === 'auto' ? undefined : choice
}

export function setRegionFormatBlock(choice: RegionFormatChoiceBlock): void {
  setStorageItem(STORAGE_KEYS.regionFormat, choice)
  held = null
  if (typeof window === 'undefined') return
  void window.electronAPI?.regionFormatSetPersisted?.(choice === 'auto' ? null : choice)
  window.dispatchEvent(new CustomEvent(REGION_FORMAT_CHANGED_EVENT_BLOCK))
}
