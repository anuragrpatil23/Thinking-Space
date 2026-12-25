// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { buildThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/units/obsidianWikilinkBlock'

// A note opened before the first sync has listed the files says "not found", and shows the picture once they are listed.
const vault = vi.hoisted(() => ({ path: null as string | null, read: [] as string[], listeners: new Set<() => void>() }))
vi.mock('@/services/orchestrators/obsidianLinkOrch', () => ({
  resolveWikilinkAssetTargetOrch: async () => vault.path,
  resolveMarkdownLinkFileOrch: async ({ currentPath, path }: { currentPath: string; path: string }) => `${currentPath} -> ${path}`,
  onVaultAssetsListedOrch: (listener: () => void) => { vault.listeners.add(listener); return () => { vault.listeners.delete(listener) } },
}))
vi.mock('@/services/orchestrators/imageDocumentsOrch', () => ({ readImageDocumentOrch: async (path: string) => { vault.read.push(path); return { bytes: new Uint8Array([1]), mime: 'image/png' } } }))

const { MarkdownWikilinkImageBlock } = await import('@/components/lego_blocks/units/MarkdownWikilinkImageBlock')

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

it('a picture written as plain markdown, as Notion exports it, is read from the vault; one of the internet is not', async () => {
  Object.assign(URL, { createObjectURL: () => 'blob:picture', revokeObjectURL: () => undefined })
  vault.read = []
  render(<><MarkdownWikilinkImageBlock src="Images%201/Untitled.png" alt="Untitled" currentPath="Export/Page.md" /><MarkdownWikilinkImageBlock src="https://example.com/a.png" alt="Far" currentPath="Export/Page.md" /></>)
  expect((await screen.findByAltText('Untitled')).getAttribute('src')).toBe('blob:picture')
  expect(screen.getByAltText('Far').getAttribute('src')).toBe('https://example.com/a.png')
  expect(vault.read).toEqual(['Export/Page.md -> Images 1/Untitled.png'])
})
