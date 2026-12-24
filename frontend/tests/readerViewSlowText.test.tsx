// @vitest-environment jsdom
// The text of a story can take seconds: what was marked meanwhile stays, and a line that was down is asked again.
import { act, renderHook, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useRssArticleReaderBlock } from '@/components/lego_blocks/hooks/shared/useRssArticleReaderBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...(await original<object>()), isElectron: () => true }))
vi.mock('@/services/lego_blocks/units/articleExtractBlock', () => ({ extractArticleTextBlock: async (html: string) => html || null }))
vi.mock('@/services/orchestrators/rssFeedOrch', () => ({ setRssItemFullTextOrch: async () => true }))

const fetchText = vi.fn()
const story = (id: string) => ({ id, feedId: 'moon', title: 'A crater', link: `https://example.com/${id}`, description: 'Short.', tags: [], keep: false, read: false }) as unknown as RssFeedItemBlock
beforeEach(() => { fetchText.mockReset(); Object.assign(window, { electronAPI: { fetchText } }) })

const open = (id: string) => renderHook(() => {
  const [item, setItem] = useState(story(id))
  return { item, setItem, reader: useRssArticleReaderBlock({ item, native: true, onItemUpdate: setItem }) }
})

it('a story kept while its text was on the way is still kept', async () => {
  let answer: (page: object) => void = () => {}
  fetchText.mockReturnValue(new Promise((resolve) => { answer = resolve }))
  const { result } = open('one')
  act(() => result.current.reader.toggle())
  act(() => result.current.setItem((item) => ({ ...item, keep: true, read: true })))
  await act(async () => { answer({ status: 200, body: 'The whole story.' }) })
  await waitFor(() => expect(result.current.item.textInCache).toBe(true))
  expect(result.current.item).toMatchObject({ keep: true, read: true, description: 'The whole story.' })
})

it('a page that could not be reached can be asked for again; one without an article cannot', async () => {
  fetchText.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ status: 200, body: 'The whole story.' })
  const { result } = open('two')
  await act(async () => { result.current.reader.toggle() })
  await waitFor(() => expect(result.current.reader.isOn).toBe(false))
  expect(result.current.reader.isPossible).toBe(true)
  await act(async () => { result.current.reader.toggle() })
  await waitFor(() => expect(result.current.reader.isTextShown).toBe(true))

  fetchText.mockResolvedValue({ status: 200, body: '' })
  const { result: none } = open('three')
  await act(async () => { none.current.reader.toggle() })
  await waitFor(() => expect(none.current.reader.note).toBe('No reader view for this page.'))
  expect(none.current.reader.isPossible).toBe(false)
})
