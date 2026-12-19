// @vitest-environment jsdom
// A <webview> throws (it does not reject) when called before its first dom-ready. In v2.11.0 the
// step/theme effect did that at mount and the whole app fell over. This fakes that webview.
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...(await real<object>()), isElectron: () => true, getVaultFS: () => ({}) }))
vi.mock('@/components/lego_blocks/units/UIThemeBlock', () => ({ useUIThemeBlock: () => ({ resolvedColorMode: 'light' }) }))
const { default: LiveHtmlPageBlock } = await import('@/components/lego_blocks/integrations/LiveHtmlPageBlock')

type Fake = HTMLElement & { __ready?: boolean }
const calls: string[] = []
const proto = HTMLElement.prototype as unknown as Record<string, unknown>
beforeEach(() => {
  calls.length = 0
  proto.executeJavaScript = function (this: Fake, script: string) {
    if (!this.__ready) throw new Error('The WebView must be attached to the DOM and the dom-ready event emitted before this method can be called.')
    calls.push(script)
    return Promise.resolve(undefined)
  }
  proto.getURL = function (this: Fake) { if (!this.__ready) throw new Error('The WebView must be attached to the DOM and the dom-ready event emitted before this method can be called.'); return this.getAttribute('src') ?? '' }
})
afterEach(() => { delete proto.executeJavaScript; delete proto.getURL })

const page = '<script>const d = kit.drawing({ THREE })</script>'
const ready = (container: HTMLElement) => { const w = container.querySelector('webview') as Fake; w.__ready = true; act(() => { w.dispatchEvent(new Event('dom-ready')) }) }

describe('a webview that is not ready yet', () => {
  it('opening a drawing, and changing its theme and step before it loads, does not throw', () => {
    const { container, rerender } = render(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'light', step: 1 }} />)
    expect(container.querySelector('webview')).not.toBeNull()
    rerender(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'dark', step: 2 }} />)
    expect(calls).toEqual([])
  })

  it('what was asked before dom-ready is sent at dom-ready, once', () => {
    const { container, rerender } = render(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'light', step: 1 }} />)
    rerender(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'dark', step: 2 }} />)
    ready(container)
    const sent = calls.filter((c) => c.includes('setTheme'))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('d.setTheme?.("dark")')
    expect(sent[0]).toContain('d.go?.(2)')
    rerender(<LiveHtmlPageBlock html={page} title="t" drawing={{ theme: 'light', step: 2 }} />)
    expect(calls.filter((c) => c.includes('setTheme?.("light")'))).toHaveLength(1)
  })
})
