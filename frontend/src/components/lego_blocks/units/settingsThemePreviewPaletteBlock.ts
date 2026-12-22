// style-drift: palette
// The small pictures of each theme in Settings ▸ Appearance, and the selection colours
// offered there. A picture shows a theme that is not the one on screen, so it cannot be
// drawn with the named colours: those are the current theme's.

import type { UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'

export interface ThemePreviewPaletteBlock {
  rail: string
  sidebar: string
  page: string
  ink: string
}

export const THEME_PREVIEW_PALETTE_BLOCK: Record<UIThemeId, ThemePreviewPaletteBlock> = {
  classic: { rail: '#e9e9ec', sidebar: '#f4f4f5', page: '#ffffff', ink: '#9a9aa1' },
  kraft: { rail: '#d8c9b1', sidebar: '#e6dac6', page: '#fbf7ef', ink: '#8b7355' },
  ink: { rail: '#15171d', sidebar: '#1f222a', page: '#f6f6f8', ink: '#8d90a0' },
  moon: { rail: '#1a2140', sidebar: '#232b52', page: '#f3f3f8', ink: '#8790c0' },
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
