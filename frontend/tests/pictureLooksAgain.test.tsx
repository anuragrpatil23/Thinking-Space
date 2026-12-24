// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { buildThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/integrations/obsidianWikilinkBlock'

// A note opened before the first sync has listed the files says "not found", and shows the picture once they are listed.
const vault = vi.hoisted(() => ({ path: null as string | null, listeners: new Set<() => void>() }))
vi.mock('@/services/orchestrators/obsidianLinkOrch', () => ({
  resolveWikilinkAssetTargetOrch: async () => vault.path,
  onVaultAssetsListedOrch: (listener: () => void) => { vault.listeners.add(listener); return () => { vault.listeners.delete(listener) } },
}))
vi.mock('@/services/orchestrators/imageDocumentsOrch', () => ({ readImageDocumentOrch: async () => ({ bytes: new Uint8Array([1]), mime: 'image/png' }) }))

const { MarkdownWikilinkImageBlock } = await import('@/components/lego_blocks/integrations/MarkdownWikilinkImageBlock')

it('a picture not found looks again when the list of files changes, and stops once it is there', async () => {
  Object.assign(URL, { createObjectURL: () => 'blob:picture', revokeObjectURL: () => undefined })
  render(<MarkdownWikilinkImageBlock src={buildThinkingSpaceWikilinkHrefBlock('harbour.png')} alt="The harbour" currentPath="Notes/Gauge.md" />)
  await screen.findByText(/not found/)
  await act(async () => { vault.listeners.forEach(tell => tell()) })
  expect(screen.getByText(/not found/)).toBeTruthy()
  vault.path = 'Pictures/harbour.png'
  await act(async () => { vault.listeners.forEach(tell => tell()) })
  expect((await screen.findByAltText('The harbour')).getAttribute('src')).toBe('blob:picture')
  expect(vault.listeners.size).toBe(0)
})
