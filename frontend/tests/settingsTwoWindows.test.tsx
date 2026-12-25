// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import SettingsWritingSectionBlock from '@/components/lego_blocks/integrations/SettingsWritingSectionBlock'
import { readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

beforeEach(() => localStorage.clear())

it('a switch pressed in one window does not put back what another window changed since', () => {
  render(<SettingsWritingSectionBlock />)
  // The other window: the font, with this page open and none the wiser.
  localStorage.setItem(STORAGE_KEYS.markdownEditorSettings, JSON.stringify({ documentFontFamily: 'serif' }))
  fireEvent.click(screen.getByRole('switch', { name: /Show formatting/ }))
  expect(readMarkdownEditorSettingsBlock()).toMatchObject({ documentFontFamily: 'serif', livePreviewSyntaxHiding: false })
})
