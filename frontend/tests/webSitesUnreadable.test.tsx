// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The list of sites is there but cannot be read just now (iCloud still has it): nothing says a site is gone.

const file = { state: 'busy' as 'busy' | 'there' }
const SITES = JSON.stringify({ bookmarks: [{ id: 'tides', name: 'Tides', url: 'https://tides.example', partition: 'persist:web-tides', groupId: null }], groups: [] })
vi.mock('@/services/lego_blocks/integrations/readIfThereBlock', async load => ({
  ...await load<object>(),
  readIfThereBlock: async () => { if (file.state === 'busy') throw new Error('EAGAIN'); return SITES },
}))
vi.mock('@/components/lego_blocks/integrations/UrlDocumentBlock', () => ({ default: ({ url }: { url: string }) => <p>{`page ${url}`}</p> }))
const { default: CanvasWebWidgetBlock } = await import('@/components/lego_blocks/integrations/CanvasWebWidgetBlock')
const { default: CanvasWebWidgetPickerBlock } = await import('@/components/lego_blocks/integrations/CanvasWebWidgetPickerBlock')
const { SettingsWebSectionBlock } = await import('@/components/lego_blocks/integrations/SettingsWebSectionBlock')

const card = (siteId: string) => {
  const tile = { siteId, region: { x: 0, y: 0, w: 100, h: 100 }, pageWidth: 1100 } as unknown as Parameters<typeof CanvasWebWidgetBlock>[0]['tile']
  return <CanvasWebWidgetBlock tile={tile} suspended={false} reloadKey={0} />
}

beforeEach(() => { file.state = 'busy' })
afterEach(cleanup)

it.each([
  ['the card', () => card('tides'), 'page https://tides.example'],
  ['the picker', () => <CanvasWebWidgetPickerBlock onPick={() => {}} onClose={() => {}} />, 'Tides'],
  ['Settings', () => <SettingsWebSectionBlock />, 'Tides'],
])('%s says the list could not be read, and reads it when the person is back', async (_, page, shown) => {
  render(page())
  expect(await screen.findByText(/list of sites could not be read/)).toBeTruthy()
  expect(screen.queryByText(/no longer|No sites yet/)).toBeNull()
  file.state = 'there'
  fireEvent(window, new Event('focus'))
  await waitFor(() => expect(screen.getByText(shown)).toBeTruthy())
  expect(screen.queryByText(/could not be read/)).toBeNull()
})

it('a card whose site was removed still says so', async () => {
  file.state = 'there'
  render(card('gone'))
  expect(await screen.findByText(/no longer/)).toBeTruthy()
})
