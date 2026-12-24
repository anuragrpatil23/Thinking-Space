// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addWebSiteOrch, readWebSitePreferencesOrch, removeWebSiteOrch, updateWebSiteOrch } from '@/services/orchestrators/webSiteOrch'

const files = new Map<string, string>()
const soon = () => new Promise(resolve => setTimeout(resolve, 1))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async load => ({ ...await load<object>(), getVaultFS: () => ({
  read: async (path: string) => { await soon(); if (!files.has(path)) throw new Error('ENOENT: no such file or directory'); return files.get(path) },
  write: async (path: string, text: string) => { await soon(); files.set(path, text) },
  exists: async (path: string) => files.has(path), mkdir: async () => {}, list: async () => ({ files: [], folders: [] }),
}) }))
vi.mock('@/components/lego_blocks/integrations/UrlDocumentBlock', () => ({ default: ({ url }: { url: string }) => <p>{`page ${url}`}</p> }))
const { default: CanvasWebWidgetBlock } = await import('@/components/lego_blocks/integrations/CanvasWebWidgetBlock')

beforeEach(() => files.clear())
afterEach(cleanup)

it('two changes to the sites at once are both kept', async () => {
  await Promise.all([addWebSiteOrch('Tides', 'https://tides.example', null), addWebSiteOrch('Moon', 'https://moon.example', null)])
  expect((await readWebSitePreferencesOrch()).bookmarks.map(site => site.name).sort()).toEqual(['Moon', 'Tides'])
})

it('a card on screen follows its site: a new address, and gone when it is removed', async () => {
  const site = await addWebSiteOrch('Tides', 'https://tides.example', null)
  const tile = { siteId: site.id, region: { x: 0, y: 0, w: 100, h: 100 }, pageWidth: 1100 } as unknown as Parameters<typeof CanvasWebWidgetBlock>[0]['tile']
  render(<CanvasWebWidgetBlock tile={tile} suspended={false} reloadKey={0} />)
  await screen.findByText('page https://tides.example')
  await act(() => updateWebSiteOrch(site.id, { url: 'https://tides.example/new' }))
  await screen.findByText('page https://tides.example/new')
  await act(() => removeWebSiteOrch(site.id))
  await screen.findByText(/no longer/)
})
