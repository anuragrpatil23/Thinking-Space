// @vitest-environment jsdom
// The page around an open note is drawn anew for its own reasons (a return to Files hands the note a
// new way to open links): the note's text is not, and a link still opens the newest way.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@/services/orchestrators/obsidianLinkOrch', async (original) => ({
  ...await original<object>(),
  resolveWikilinkAssetTargetOrch: async () => 'notes/beans.md',
}))

const { useMarkdownViewRenderingBlock } = await import('@/components/lego_blocks/hooks/shared/useMarkdownViewRenderingBlock')

const setNavigationError = vi.fn()
const text = 'Sow [the beans](beans.md) in May.'

function Note({ openLinkedPath }: { openLinkedPath: (path: string) => void }) {
  const view = useMarkdownViewRenderingBlock({ openLinkedPath, path: 'notes/garden.md', setNavigationError, renderedViewMarkdown: text })
  return <ReactMarkdown remarkPlugins={view.markdownRemarkPlugins} rehypePlugins={view.markdownRehypePlugins} components={view.markdownComponents}>{text}</ReactMarkdown>
}

afterEach(cleanup)

it('keeps the note’s own elements when the page hands over a new way to open links, and opens by the new one', async () => {
  const before = vi.fn()
  const now = vi.fn()
  const { rerender } = render(<Note openLinkedPath={before} />)
  const link = screen.getByText('the beans')
  rerender(<Note openLinkedPath={now} />)
  expect(screen.getByText('the beans')).toBe(link)
  fireEvent.click(link)
  await waitFor(() => expect(now).toHaveBeenCalledWith('notes/beans.md'))
  expect(before).not.toHaveBeenCalled()
})
