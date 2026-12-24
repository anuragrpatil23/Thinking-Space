/** How what is selected looks, in every theme (themes/selection.css). It is an attribute on the page, so a change
 *  draws nothing again. Kept with the vault's other choices of look (vaultUiPreferencesBlock). */
export type SelectionStyleBlock = 'automatic' | 'white' | 'flat' | 'colour'

export const SELECTION_STYLES_BLOCK: ReadonlyArray<{ id: SelectionStyleBlock; label: string; description: string }> = [
  { id: 'automatic', label: 'Automatic', description: 'White by day, a quiet grey in the dark.' },
  { id: 'white', label: 'White', description: 'White, also in the dark.' },
  { id: 'flat', label: 'Flat', description: 'A quiet grey without a shadow, day and night.' },
  { id: 'colour', label: 'Colour', description: 'The selection colour, pale by day and dimmed in the dark.' },
]

export const normalizeSelectionStyleBlock = (value: unknown): SelectionStyleBlock =>
  SELECTION_STYLES_BLOCK.find(style => style.id === value)?.id ?? 'automatic'

export const readSelectionStyleBlock = (): SelectionStyleBlock => normalizeSelectionStyleBlock(document.documentElement.dataset.selection)

export function showSelectionStyleBlock(style: SelectionStyleBlock): void {
  if (style === 'automatic') delete document.documentElement.dataset.selection
  else document.documentElement.dataset.selection = style
}
