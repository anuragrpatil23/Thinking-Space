// @vitest-environment jsdom
// A picture in the note editor: a grey box while it loads, then the picture, with nobody touching the note.
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMarkdownInlineImageExtensionBlock } from '@/components/lego_blocks/units/markdownInlineImageExtensionBlock'

const file = vi.hoisted(() => ({ read: vi.fn(), listed: [] as Array<() => void> }))
vi.mock('@/services/orchestrators/imageDocumentsOrch', () => ({ readImageDocumentOrch: file.read }))
vi.mock('@/services/orchestrators/obsidianLinkOrch', () => ({
  onVaultAssetsListedOrch: (tell: () => void) => { file.listed.push(tell); return () => undefined },
  resolveMarkdownLinkFileOrch: async ({ path }: { path: string }) => path,
  resolveWikilinkAssetTargetOrch: async ({ target }: { target: string }) => target,
}))

let view: EditorView
beforeEach(() => {
  vi.stubGlobal('Image', class { onload = () => undefined; naturalWidth = 20; naturalHeight = 10; set src(_: string) { queueMicrotask(() => this.onload()) } })
  URL.createObjectURL = () => 'blob:picture'
  URL.revokeObjectURL = () => undefined
})
afterEach(() => { view.destroy(); file.read.mockReset(); file.listed.length = 0; vi.unstubAllGlobals() })
const open = (name: string) => {
  const doc = `![[assets/${name}.png]]\n\nthis is pretty`
  view = new EditorView({ parent: document.body, state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: createMarkdownInlineImageExtensionBlock({ getCurrentPath: () => 'thoughts/a.md' }) }) })
}
const picture = () => view.dom.querySelector('.ltm-cm-inline-image img')?.getAttribute('src')

it('takes the place of its grey box once it is loaded', async () => {
  file.read.mockResolvedValue({ bytes: new Uint8Array([1]), mime: 'image/png' })
  open('one')
  expect(picture()).toBeUndefined()
  await vi.waitFor(() => expect(picture()).toBe('blob:picture'))
})
it('says so when it is not there, and shows it when it has come', async () => {
  file.read.mockRejectedValueOnce(new Error('not found'))
  open('two')
  await vi.waitFor(() => expect(view.dom.textContent).toContain('image not found: assets/two.png'))
  file.read.mockResolvedValue({ bytes: new Uint8Array([1]), mime: 'image/png' })
  for (const tell of file.listed) tell()
  await vi.waitFor(() => expect(picture()).toBe('blob:picture'))
})
