// @vitest-environment jsdom
// A live page may ask the tab showing it for a topic, by name, and for nothing else (SECURITY.md).
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAGE_TOPIC_WAIT_SCRIPT_BLOCK, parsePageTopicReplyBlock, parsePageTopicRequestBlock } from '@/services/lego_blocks/units/pageTopicRequestBlock'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...(await real<object>()), isElectron: () => false }))
URL.createObjectURL = () => 'blob:page'
URL.revokeObjectURL = () => {}
const { default: LiveHtmlPageBlock } = await import('@/components/lego_blocks/integrations/LiveHtmlPageBlock')

const refused: unknown[] = [
  null, 'how-attention-works', ['a'], {}, { open: 3 }, { open: '' }, { open: { name: 'a' } }, { open: 'a', path: 'b' }, { open: 'x'.repeat(121) },
  { open: '../secrets' }, { open: 'folder/page' }, { open: 'https://example.com' }, { open: 'javascript:alert(1)' }, { open: 'a#b' }, { open: 'a?b=c' }, { open: '<b>a</b>' }, { open: 'a\nb' }, { open: '.hidden' }, { open: 'a\\b' },
]

describe('what a page may ask', () => {
  it('is a plain name, and nothing with a path, an address or markup in it', () => {
    for (const name of ['how-attention-works', 'gpt-2', 'qwen3.5-9b', 'Einführung 2']) expect(parsePageTopicRequestBlock({ open: name })).toBe(name)
    for (const bad of refused) expect(parsePageTopicRequestBlock(bad), JSON.stringify(bad)).toBeNull()
    expect(parsePageTopicReplyBlock('{"open":"gpt-2"}')).toBe('gpt-2')
    for (const bad of ['{nope', { open: 'gpt-2' }, `{"open":"${'x'.repeat(2000)}"}`, '{"open":"a/b"}']) expect(parsePageTopicReplyBlock(bad)).toBeNull()
  })
  it('is heard in the desktop app only from the page itself, by a script with nothing of the page in it', async () => {
    const heard = (0, eval)(PAGE_TOPIC_WAIT_SCRIPT_BLOCK) as Promise<string>
    const inner = document.body.appendChild(document.createElement('iframe'))
    dispatchEvent(new MessageEvent('message', { data: { open: 'from-a-frame-inside' }, source: inner.contentWindow }))
    dispatchEvent(new MessageEvent('message', { data: { open: 'one', more: 1 }, source: window }))
    dispatchEvent(new MessageEvent('message', { data: { open: 'two' }, source: window }))
    expect(parsePageTopicReplyBlock(await heard)).toBe('two')
    inner.remove()
  })
})

describe('the frame it is heard from', () => {
  let now = 1000
  beforeEach(() => { now += 10_000; vi.spyOn(performance, 'now').mockImplementation(() => now) })
  afterEach(() => { vi.restoreAllMocks() })
  const post = (data: unknown, source: Window | null) => act(() => { dispatchEvent(new MessageEvent('message', { data, source })) })

  it('is the page\'s own, while the reader is in it, and not too often', () => {
    const open = vi.fn()
    const { container } = render(<LiveHtmlPageBlock html="<p>a page</p>" title="t" onOpenTopic={open} />)
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-forms allow-popups')
    const ask = { open: 'how-attention-works' }
    post(ask, frame.contentWindow)
    expect(open, 'the reader is not in the page').not.toHaveBeenCalled()
    frame.focus()
    expect(document.activeElement).toBe(frame)
    post(ask, window)
    expect(open, 'another window').not.toHaveBeenCalled()
    for (const bad of refused) post(bad, frame.contentWindow)
    expect(open).not.toHaveBeenCalled()
    post(ask, frame.contentWindow)
    post(ask, frame.contentWindow)
    expect(open.mock.calls).toEqual([['how-attention-works']])
    now += 501
    post(ask, frame.contentWindow)
    expect(open).toHaveBeenCalledTimes(2)
  })
  it('is no frame at all where nobody gave a way to open a topic', () => {
    const listen = vi.spyOn(window, 'addEventListener')
    render(<LiveHtmlPageBlock html="<p>a page</p>" title="t" />)
    expect(listen.mock.calls.some(([type]) => type === 'message')).toBe(false)
  })
})
