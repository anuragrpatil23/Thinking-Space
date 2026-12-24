// style-drift: palette
// Settings ▸ Appearance: how the small picture of each theme is painted, and the selection
// colours offered there.

import type { SelectionStyleBlock } from '@/services/lego_blocks/units/selectionStyleBlock'
import { ALWAYS_DARK_THEMES_BLOCK, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'

export interface ThemePictureBlock {
  frame: string
  sidebar: string
  sidebarText: string
  page: string
  text: string
}

/** A picture is painted with the theme's own names: it wears `data-ltm-theme`, so inside it they
 *  have that theme's values (themes/named/), also while another theme is on. Picture and app
 *  cannot differ. The frame lies on a grey that stands for the blur a Mac shows through it: a dark
 *  one for a theme that is dark by day too. */
export const themePictureBlock = (themeId: UIThemeId): ThemePictureBlock => ({
  frame: `linear-gradient(hsl(var(--frame) / var(--frame-wash)) 0 0), ${ALWAYS_DARK_THEMES_BLOCK.has(themeId) ? '#2b2b2d' : '#e5e5e8'}`,
  sidebar: 'hsl(var(--sidebar))',
  sidebarText: 'hsl(var(--sidebar-muted-foreground) / 0.65)',
  page: 'hsl(var(--paper))',
  text: 'hsl(var(--muted-foreground) / 0.65)',
})

/** A selection style's picture: the picked row's fill and words, and the words of the rows beside it. */
export const selectionPictureBlock = (style: SelectionStyleBlock) => ({
  ...(style === 'white' ? { fill: 'hsl(var(--tile))', text: 'hsl(var(--tile-foreground))' }
    : { fill: `var(--selected-${style})`, text: 'hsl(var(--foreground))' }),
  rest: 'hsl(var(--sidebar-muted-foreground))',
})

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
