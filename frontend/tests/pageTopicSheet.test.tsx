// @vitest-environment jsdom
// A page opened full size is heard asking for a topic only when what opened it gave a way to open one (SECURITY.md).
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useContext } from 'react'
import { MarkdownViewerProvider } from '@/components/orchestrators/MarkdownViewerOrch'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import { PageTopicContext } from '@/components/lego_blocks/units/pageTopicContextBlock'

// the document in the sheet, down to what matters here: what it is given, and its way to another file
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock', () => ({
  default: function Sheet({ path, onOpenPath }: { path: string; onOpenPath: (path: string) => void }) {
    const open = useContext(PageTopicContext)
    return <button type="button" onClick={() => onOpenPath('b.html')}>{`${path} ${open ? 'heard' : 'not heard'}`}</button>
  },
}))

let viewer: ReturnType<typeof useMarkdownViewer>
const Opener = () => { viewer = useMarkdownViewer(); return null }

describe('a page opened full size', () => {
  it('is heard only when its opener said so, and only that file', () => {
    render(<MarkdownViewerProvider><Opener /></MarkdownViewerProvider>)
    act(() => viewer.openFile('a.html'))
    expect(screen.queryByText('a.html not heard')).toBeTruthy()
    act(() => viewer.openFile('a.html', { onOpenTopic: () => {} }))
    act(() => screen.getByText('a.html heard').click())
    expect(screen.queryByText('b.html not heard')).toBeTruthy()
    act(() => viewer.openFile('a.html', { onOpenTopic: () => {} }))
    act(() => viewer.closeFile())
    act(() => viewer.openFile('a.html'))
    expect(screen.queryByText('a.html not heard')).toBeTruthy()
  })
})
