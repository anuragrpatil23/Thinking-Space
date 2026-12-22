// @vitest-environment node
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createDrawingComponentRegistryBlock, drawingComponentCallNameBlock } from '@/services/lego_blocks/units/drawingKitComponentsBlock'
import { packDrawingBlock } from '@/services/lego_blocks/units/drawingPackBlock'

// a stand-in document whose currentScript is the tag being run
const fakeDoc = () => {
  const doc = { currentScript: null as null | { dataset: Record<string, string> } }
  const run = (dataset: Record<string, string>, f: () => void) => { doc.currentScript = { dataset }; f(); doc.currentScript = null }
  return { doc: doc as unknown as Document, run }
}

describe('drawing kit components', () => {
  it('names a call from its folder', () => {
    expect(drawingComponentCallNameBlock('gpt-block')).toBe('gptBlock')
    expect(drawingComponentCallNameBlock('gpt-block-by-block')).toBe('gptBlockByBlock')
    expect(drawingComponentCallNameBlock('labels')).toBe('labels')
  })

  it('puts a component on the kit, and hands it a kit', () => {
    const kit: Record<string, unknown> = { drawing: () => 'core' }
    const { doc, run } = fakeDoc(), r = createDrawingComponentRegistryBlock(kit, doc)
    run({ drawingComponent: 'gpt-block@2', drawingFor: 'page' }, () => r.component('gpt-block', (o, k) => ({ o, core: (k as typeof kit).drawing === kit.drawing })))
    expect((kit.gptBlock as (o: unknown) => unknown)({ layers: 12 })).toEqual({ o: { layers: 12 }, core: true })
    expect(r.components()).toEqual(['gpt-block@2'])
  })

  it('keeps two versions apart: the page has one, a drawing inside it the other', () => {
    const kit: Record<string, unknown> = {}
    const { doc, run } = fakeDoc(), r = createDrawingComponentRegistryBlock(kit, doc)
    // the nested drawing's own dependency may load before or after the drawing itself
    run({ drawingComponent: 'gpt-block@1', drawingFor: 'gpt-block-by-block@3' }, () => r.component('gpt-block', () => 'v1'))
    run({ drawingComponent: 'gpt-block-by-block@3', drawingFor: 'page' }, () => r.component('gpt-block-by-block', (_, k) => (k as { gptBlock: () => string }).gptBlock()))
    run({ drawingComponent: 'gpt-block@2', drawingFor: 'page' }, () => r.component('gpt-block', () => 'v2'))
    expect((kit.gptBlock as () => string)()).toBe('v2')
    expect((kit.gptBlockByBlock as () => string)()).toBe('v1')
  })

  it('one copy can serve the page and a component at once', () => {
    const kit: Record<string, unknown> = {}
    const { doc, run } = fakeDoc(), r = createDrawingComponentRegistryBlock(kit, doc)
    run({ drawingComponent: 'token-strip@1', drawingFor: 'page gpt-block@2' }, () => r.component('token-strip', () => 'strip'))
    run({ drawingComponent: 'gpt-block@2', drawingFor: 'page' }, () => r.component('gpt-block', (_, k) => (k as { tokenStrip: () => string }).tokenStrip()))
    expect((kit.tokenStrip as () => string)()).toBe('strip')
    expect((kit.gptBlock as () => string)()).toBe('strip')
  })

  it("never hides a call of core's", () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const kit: Record<string, unknown> = { labels: 'core' }
    const { doc, run } = fakeDoc(), r = createDrawingComponentRegistryBlock(kit, doc)
    run({ drawingComponent: 'labels@1', drawingFor: 'page' }, () => r.component('labels', () => 'mine'))
    expect(kit.labels).toBe('core')
    expect(err.mock.calls[0][0]).toMatch(/would hide kit.labels/)
    err.mockRestore()
  })

  it('a tag written by hand, with no labels, is the page\'s at version "local"', () => {
    const kit: Record<string, unknown> = {}
    const r = createDrawingComponentRegistryBlock(kit, null)
    r.component('bar-table', () => 1)
    expect(r.components()).toEqual(['bar-table@local'])
    expect((kit.barTable as () => number)()).toBe(1)
  })
})

describe('the tags in the source page', () => {
  it('a page without the drawing kit gets it before its first script', async () => {
    const { writeDrawingComponentTagsBlock } = await import('@/services/lego_blocks/units/drawingComponentsBlock')
    const out = writeDrawingComponentTagsBlock('<title>x</title>\n<script src="three.min.js"></script>', [{ name: 'weight-table', version: 'local', for: ['page'] }])
    expect(out).toBe('<title>x</title>\n<script src="drawing-kit.js"></script>\n<!-- drawing kit components: thinkspc drawing add and update write this part; components.json says which -->\n<script src="components/weight-table/local/index.js" data-drawing-component="weight-table@local" data-drawing-for="page"></script>\n<!-- /drawing kit components -->\n<script src="three.min.js"></script>')
    // and written again, the block is replaced where it stands
    expect(writeDrawingComponentTagsBlock(out, [])).toBe('<title>x</title>\n<script src="drawing-kit.js"></script>\n<script src="three.min.js"></script>')
  })
})

describe('components in the finished page', () => {
  it('each keeps its name, its users and its fingerprint, and the page lists them', async () => {
    const code = "kit.component('gpt-block', () => '</script>')"
    const page = '<!doctype html><html><script src="drawing-kit.js"></script>\n<script src="components/gpt-block/2/index.js" data-drawing-component="gpt-block@2" data-drawing-for="page"></script>\n<script>kit.gptBlock()</script></html>'
    const files: Record<string, string> = { 'drawing-kit.js': 'window.kit={}', 'components/gpt-block/2/index.js': code }
    const { html, notes } = await packDrawingBlock({
      html: page,
      readLocal: async (p) => (p in files ? new TextEncoder().encode(files[p]) : null),
      readPackage: async () => { throw new Error('no packages') },
    })
    const sha = createHash('sha256').update(code).digest('hex')
    expect(html).toContain(`<script data-drawing-component="gpt-block@2" data-drawing-for="page" data-sha256="${sha}">\nkit.component('gpt-block', () => '<\\/script>')\n</script>`)
    expect(html.startsWith('<!doctype html>\n<!-- drawing kit components: gpt-block@2 -->')).toBe(true)
    expect(notes).toContain('Components inside: gpt-block@2.')
    // a page with no components is packed as before
    const plain = await packDrawingBlock({ html: '<!doctype html><script src="a.js"></script>', readLocal: async () => new TextEncoder().encode('1'), readPackage: async () => { throw new Error() } })
    expect(plain.html).not.toContain('drawing kit components')
  })
})
