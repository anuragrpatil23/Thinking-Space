// style-drift: palette
// Settings ▸ Appearance: how the small picture of each theme is painted, and the selection
// colours offered there.

import type { UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'

export interface ThemePictureBlock {
  frame: string
  sidebar: string
  page: string
  text: string
}

/** A picture is painted with the theme's own names: it wears `data-ltm-theme`, so inside it they
 *  have that theme's values (themes/named/), also while another theme is on. Picture and app
 *  cannot differ. The frame lies on a grey that stands for the blur a Mac shows through it. */
export const THEME_PICTURE_BLOCK: ThemePictureBlock = {
  frame: 'linear-gradient(hsl(var(--frame) / var(--frame-wash)) 0 0), #e5e5e8',
  sidebar: 'hsl(var(--sidebar))',
  page: 'hsl(var(--sheet))',
  text: 'hsl(var(--muted-foreground) / 0.65)',
}

/** Ink and Moon show a dark rail beside a light page, which the app does not draw yet: Anurag
 *  picks which of the two gives way (asked 2026-12-22). Then this list goes. Never add to it:
 *  tests/themeNames.test.ts holds it to these two. */
export const THEME_PICTURE_UNDECIDED_BLOCK: Partial<Record<UIThemeId, ThemePictureBlock>> = {
  ink: { frame: '#15171d', sidebar: '#1f222a', page: '#f6f6f8', text: '#8d90a0' },
  moon: { frame: '#1a2140', sidebar: '#232b52', page: '#f3f3f8', text: '#8790c0' },
}

/** The colours offered as dots, after "your device's own". Any other is one tap away. */
export const SELECTION_COLOR_CHOICES_BLOCK: Array<{ hex: string; label: string }> = [
  { hex: '#2f6fde', label: 'Blue' },
  { hex: '#8e5bd8', label: 'Purple' },
  { hex: '#e0457b', label: 'Pink' },
  { hex: '#e5534b', label: 'Red' },
  { hex: '#ef8b2c', label: 'Orange' },
  { hex: '#3ba55c', label: 'Green' },
  { hex: '#8c8c93', label: 'Graphite' },
]

/** The "follow the device" dot. */
export const SYSTEM_SELECTION_COLOR_SWATCH_BLOCK = 'conic-gradient(#ff5f57, #febc2e, #28c840, #2f6fde, #af52de, #ff5f57)'
