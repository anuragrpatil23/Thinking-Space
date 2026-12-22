// @vitest-environment jsdom
// The desktop side panel for a drawing's details. No development Electron is run, so this is the
// only place it is seen: a fake webview reports what a page would, and the panel follows.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...(await real<object>()), isElectron: () => true, getVaultFS: () => ({}) }))
vi.mock('@/components/lego_blocks/units/UIThemeBlock', () => ({ useUIThemeBlock: () => ({ resolvedColorMode: 'light' }) }))
const { default: LiveHtmlPageBlock } = await import('@/components/lego_blocks/integrations/LiveHtmlPageBlock')

const sent: string[] = []
let answer: ((s: string) => void) | null = null
// Who waits for the panel's next ask for a report. The test answers one ask, then waits for the next:
// that next ask is the panel saying it has taken the report in, however long a busy machine takes.
const asking: Array<() => void> = []
const nextAsk = () => (answer ? Promise.resolve() : new Promise<void>((r) => { asking.push(r) }))
const proto = HTMLElement.prototype as unknown as Record<string, unknown>
beforeEach(() => {
  sent.length = 0; answer = null; asking.length = 0
  // the page's report waits until it changes; here the test says when
  proto.executeJavaScript = (script: string) => (script.startsWith('new Promise((done)') ? new Promise((r) => { answer = r; asking.splice(0).forEach((f) => f()) }) : (sent.push(script), Promise.resolve(undefined)))
  proto.getURL = () => ''
})
afterEach(() => { cleanup(); delete proto.executeJavaScript; delete proto.getURL })

const details = { things: [{ id: 'hb', title: 'Hemoglobin', text: 'Carries oxygen. See [step 2](#step=2).' }], sections: [{ title: 'The words', text: 'A [protein](#thing=hb) is a chain.' }] }
const tell = async (o: object) => {
  await act(async () => {
    await nextAsk()
    const reply = answer!
    answer = null
    reply(JSON.stringify({ now: 1, moments: ['1. The body', '2. The cell'], steps: ['The **body** makes red cells.', ''], details, shown: '', ...o }))
    await nextAsk()
  })
}
const open = async () => {
  const view = render(<LiveHtmlPageBlock html="<script>window.drawing = {}</script>" title="t" drawing={{ theme: 'light' }} />)
  act(() => { view.container.querySelector('webview')!.dispatchEvent(new Event('dom-ready')) })
  return view
}

describe('a drawing that gives details, in the desktop app', () => {
  it('starts closed with a Details button, tells the page the app shows them, and opens on the step', async () => {
    const { container } = await open()
    await tell({})
    expect(container.querySelector('[data-resizable-pane]')).toBeNull()
    expect(sent.some((s) => s.includes('d.hostDetails?.(true)'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    expect(screen.getByText('Step 1 of 2')).toBeTruthy()
    expect(screen.getByText('The body')).toBeTruthy()
    expect(screen.getByText('The words')).toBeTruthy()
  })

  it('a thing tapped in the drawing opens the panel on it; a step link moves the drawing; a word points at its thing', async () => {
    const { container } = await open()
    await tell({})
    await tell({ shown: 'hb' })
    expect(container.querySelector('[data-resizable-pane]')).not.toBeNull()
    expect(screen.getByText('Hemoglobin')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'step 2' }))
    expect(sent[sent.length - 1]).toContain('d.go?.(2)')
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'protein' }))
    expect(sent[sent.length - 1]).toContain('d.show?.("hb")')
    // the drawing moved on: the step is in focus again
    await tell({ now: 2, shown: 'hb' })
    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
  })

  it('a page whose details break the rules shows no panel, and its steps still work', async () => {
    const onMoment = vi.fn()
    const view = render(<LiveHtmlPageBlock html="<script>window.drawing = {}</script>" title="t" drawing={{ theme: 'light', onMoment }} />)
    act(() => { view.container.querySelector('webview')!.dispatchEvent(new Event('dom-ready')) })
    await tell({ details: { things: [{ id: 'x y', title: 't', text: 'x' }] } })
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull()
    expect(onMoment).toHaveBeenCalledWith(expect.objectContaining({ now: 1, details: null }))
  })
})
