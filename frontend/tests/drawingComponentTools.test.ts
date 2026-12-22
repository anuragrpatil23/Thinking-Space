// @vitest-environment node
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDrawingComponentToolsBlock } from '@/services/lego_blocks/integrations/drawingComponentToolsBlock'
import { packedDrawingComponentsBlock } from '@/services/lego_blocks/units/drawingComponentsBlock'
import { packDrawingBlock } from '@/services/lego_blocks/units/drawingPackBlock'

let root = '', shelf = ''
const page = (name: string) => `<!doctype html>\n<title>${name}</title>\n<script src="drawing-kit.js"></script>\n<script type="module">\nconst x = kit.tokenStrip({})\n</script>\n`
const drawing = (name: string) => {
  const folder = path.join(root, '.html-parts', name)
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, 'drawing-kit.js'), 'window.kit = {}')
  fs.writeFileSync(path.join(folder, `${name}.html`), page(name))
}
const find = (name: string) => ({ name, folder: path.join(root, '.html-parts', name), source: path.join(root, '.html-parts', name, `${name}.html`) })
const tools = createDrawingComponentToolsBlock(find)
const read = (...p: string[]) => fs.readFileSync(path.join(root, '.html-parts', ...p), 'utf8')
const git = (...a: string[]) => execFileSync('git', ['-C', shelf, ...a], { encoding: 'utf8' })

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'drawing-components-'))
  shelf = path.join(root, 'drawing-kit')
  fs.mkdirSync(shelf)
  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'test')
  process.env.THINKSPC_DRAWING_KIT = shelf
  for (const d of ['lora', 'sparse', 'old', 'keep-local', 'keep-changed', 'keep-gone']) drawing(d)
})
afterAll(() => { delete process.env.THINKSPC_DRAWING_KIT; fs.rmSync(root, { recursive: true, force: true }) })

describe('the drawing kit, from one drawing to another', () => {
  it('starts a component inside a drawing, not shared yet', async () => {
    const r = await tools.add({ name: 'token-strip', drawing: 'lora', new: true })
    expect(r.report).toMatch(/kit\.tokenStrip/)
    expect(JSON.parse(read('lora', 'components.json'))).toEqual({ 'token-strip': 'local' })
    expect(read('lora', 'lora.html')).toContain('<script src="drawing-kit.js"></script>\n<!-- drawing kit components')
    expect(read('lora', 'lora.html')).toContain('<script src="components/token-strip/local/index.js" data-drawing-component="token-strip@local" data-drawing-for="page"></script>')
  })

  it('refuses a name the kit already has', async () => {
    await expect(tools.add({ name: 'labels', drawing: 'lora', new: true })).rejects.toThrow(/already the drawing kit's own/)
  })

  it('shares it as version 1, committed, and the drawing holds 1', async () => {
    fs.writeFileSync(path.join(root, '.html-parts/lora/components/token-strip/local/README.md'), '# token-strip\n\nA row of words as tiles.\n')
    const r = await tools.share({ name: 'token-strip', drawing: 'lora' })
    expect(r.report).toMatch(/Shared token-strip 1/)
    expect(r.report).toMatch(/committed/)
    expect(fs.existsSync(path.join(shelf, 'token-strip/1/index.js'))).toBe(true)
    expect(JSON.parse(read('lora', 'components.json'))).toEqual({ 'token-strip': 1 })
    expect(fs.existsSync(path.join(root, '.html-parts/lora/components/token-strip/local'))).toBe(false)
    expect(fs.readFileSync(path.join(shelf, 'README.md'), 'utf8')).toContain('| token-strip | 1 | `kit.tokenStrip()` | A row of words as tiles. |')
    expect(git('log', '--format=%s')).toContain('token-strip 1, from the drawing lora')
  })

  it('a second drawing adds its own copy; a change in one is seen, shared as 2, and the other moves only when asked', async () => {
    await tools.add({ name: 'token-strip', drawing: 'sparse' })
    expect(read('sparse', 'components/token-strip/1/index.js')).toBe(fs.readFileSync(path.join(shelf, 'token-strip/1/index.js'), 'utf8'))
    fs.appendFileSync(path.join(root, '.html-parts/lora/components/token-strip/1/index.js'), '// wider tiles\n')
    expect((await tools.components({ drawing: 'lora' })).report).toMatch(/token-strip@1: changed from 1 on the shelf/)
    await expect(tools.update({ name: 'token-strip', drawing: 'lora' })).resolves.toMatchObject({ report: expect.stringMatching(/already has token-strip 1/) })
    await tools.share({ name: 'token-strip', drawing: 'lora', message: 'wider tiles' })
    expect(git('log', '-1', '--format=%s').trim()).toBe('token-strip 2: wider tiles')
    expect(fs.readFileSync(path.join(shelf, 'token-strip/1/index.js'), 'utf8')).not.toContain('wider') // a shared version never changes
    expect((await tools.components({ drawing: 'sparse' })).report).toMatch(/token-strip@1: the shelf has 2/)
    const u = await tools.update({ name: 'token-strip', drawing: 'sparse' })
    expect(u.report).toMatch(/token-strip 1 -> 2/)
    expect(fs.existsSync(path.join(root, '.html-parts/sparse/components/token-strip/1'))).toBe(false)
    expect(read('sparse', 'sparse.html')).toContain('data-drawing-component="token-strip@2"')
  })

  it('will not drop a change without --force', async () => {
    await tools.add({ name: 'token-strip', drawing: 'old', version: '1' })
    fs.appendFileSync(path.join(root, '.html-parts/old/components/token-strip/1/index.js'), '// mine\n')
    await expect(tools.update({ name: 'token-strip', drawing: 'old' })).rejects.toThrow(/was changed/)
  })

  it('a component that uses components brings them, and two versions sit side by side', async () => {
    // gpt-block, made in lora, uses token-strip 2
    await tools.add({ name: 'gpt-block', drawing: 'lora', new: true })
    fs.writeFileSync(path.join(root, '.html-parts/lora/components/gpt-block/local/components.json'), '{ "token-strip": 2 }')
    await tools.share({ name: 'gpt-block', drawing: 'lora' })
    expect(fs.readFileSync(path.join(shelf, 'gpt-block/1/components.json'), 'utf8')).toContain('"token-strip": 2')
    // old keeps token-strip 1 for itself, and gets 2 for gpt-block
    await tools.add({ name: 'gpt-block', drawing: 'old' })
    const html = read('old', 'old.html')
    expect(html).toContain('data-drawing-component="token-strip@1" data-drawing-for="page"')
    expect(html).toContain('data-drawing-component="token-strip@2" data-drawing-for="gpt-block@1"')
    expect(html).toContain('data-drawing-component="gpt-block@1" data-drawing-for="page"')
    expect((await tools.components({ drawing: 'old' })).report).toMatch(/token-strip@2 \(for gpt-block@1\): as on the shelf/)
  })

  it('swaps one component inside a finished page, and nothing else', async () => {
    const d = find('sparse'), src = fs.readFileSync(d.source, 'utf8')
    const packed = await packDrawingBlock({ html: src, readLocal: async (p) => { try { return fs.readFileSync(path.join(d.folder, p)) } catch { return null } }, readPackage: async () => { throw new Error('none') } })
    // put the page on 1 again, as a page built a while ago would be
    const one = fs.readFileSync(path.join(shelf, 'token-strip/1/index.js'), 'utf8')
    const { createHash } = await import('node:crypto')
    const old = packed.html.replace(/<script data-drawing-component="token-strip@2"[^>]*>[\s\S]*?<\/script>/, `<script data-drawing-component="token-strip@1" data-drawing-for="page" data-sha256="${createHash('sha256').update(one).digest('hex')}">\n${one}\n</script>`).replace('components: token-strip@2', 'components: token-strip@1')
    const file = path.join(root, 'sparse-built.html')
    fs.writeFileSync(file, old)
    expect((await tools.components({ page: file })).report).toMatch(/token-strip@1: the shelf has 2/)
    await tools.update({ name: 'token-strip', page: file })
    const now = fs.readFileSync(file, 'utf8'), [c] = packedDrawingComponentsBlock(now)
    expect(c.id).toBe('token-strip@2')
    expect(c.code).toBe(fs.readFileSync(path.join(shelf, 'token-strip/2/index.js'), 'utf8'))
    expect(now).toContain('<!-- drawing kit components: token-strip@2 -->')
    // everything outside the block is as it was
    const outside = (h: string) => h.replace(/<script data-drawing-component[\s\S]*?<\/script>/, '').replace(/token-strip@\d/g, '')
    expect(outside(now)).toBe(outside(old))
    // a change made inside the page is kept unless --force
    fs.writeFileSync(file, old.replace(one, one + '// edited in the page'))
    expect((await tools.components({ page: file })).report).toMatch(/changed in this page/)
    await expect(tools.update({ name: 'token-strip', page: file })).rejects.toThrow(/changed inside/)
    // a change made inside a finished page exists nowhere else: never written over, even with --force
    await expect(tools.update({ name: 'token-strip', page: file, force: true })).rejects.toThrow(/Nothing was written/)
    expect(fs.readFileSync(file, 'utf8')).toContain('// edited in the page')
  })
})

// docs/contracts/DURABILITY.md: clean-up never deletes the only copy. A copy is removed only when the shelf holds the same files.
describe('a copy that exists nowhere else is never deleted', () => {
  const at = (...p: string[]) => path.join(root, '.html-parts', ...p)
  const list = (d: string, v: object) => fs.writeFileSync(at(d, 'components.json'), JSON.stringify(v))

  it('a "local" component dropped from components.json by hand, then another add', async () => {
    await tools.add({ name: 'my-piece', drawing: 'keep-local', new: true })
    fs.writeFileSync(at('keep-local/components/my-piece/local/index.js'), '// only here')
    list('keep-local', {})
    const r = await tools.add({ name: 'token-strip', drawing: 'keep-local' })
    expect(fs.readFileSync(at('keep-local/components/my-piece/local/index.js'), 'utf8')).toBe('// only here')
    expect(r.report).toMatch(/Kept, though the page no longer uses it, because it is the only copy:\n {2}my-piece local \(not shared yet\)/)
    expect(read('keep-local', 'keep-local.html')).not.toContain('my-piece')
  })

  it('add --new never writes over a copy that is there but not listed', async () => {
    await expect(tools.add({ name: 'my-piece', drawing: 'keep-local', new: true })).rejects.toThrow(/Nothing was written/)
    expect(fs.readFileSync(at('keep-local/components/my-piece/local/index.js'), 'utf8')).toBe('// only here')
  })

  it('a copy changed in the drawing and dropped by hand, then an add of something that uses another version of it', async () => {
    await tools.add({ name: 'token-strip', drawing: 'keep-changed', version: '1' })
    fs.appendFileSync(at('keep-changed/components/token-strip/1/index.js'), '// changed here')
    list('keep-changed', {})
    const r = await tools.add({ name: 'gpt-block', drawing: 'keep-changed' }) // brings token-strip 2
    expect(fs.readFileSync(at('keep-changed/components/token-strip/1/index.js'), 'utf8')).toContain('// changed here')
    expect(r.report).toMatch(/token-strip 1 \(changed from 1 on the shelf\)/)
  })

  it('update --force moves the page on and keeps the changed copy', async () => {
    // 'old' holds a changed token-strip 1 (an earlier test)
    const r = await tools.update({ name: 'token-strip', drawing: 'old', force: true })
    expect(r.report).toMatch(/token-strip 1 -> 2/)
    expect(r.report).toMatch(/token-strip 1 \(changed from 1 on the shelf\)/)
    expect(fs.readFileSync(at('old/components/token-strip/1/index.js'), 'utf8')).toContain('// mine')
  })

  it('a copy whose version is no longer on the shelf is kept', async () => {
    await tools.add({ name: 'token-strip', drawing: 'keep-gone', version: '1' })
    // someone took version 1 off the shelf
    const away = path.join(root, 'token-strip-1-away')
    fs.renameSync(path.join(shelf, 'token-strip/1'), away)
    try {
      list('keep-gone', {})
      const r = await tools.add({ name: 'gpt-block', drawing: 'keep-gone' })
      expect(fs.existsSync(at('keep-gone/components/token-strip/1/index.js'))).toBe(true)
      expect(r.report).toMatch(/token-strip 1 \(not on the shelf\)/)
    } finally { fs.renameSync(away, path.join(shelf, 'token-strip/1')) }
  })

  it('an unused copy the shelf also holds is removed, and only that', async () => {
    // keep-gone's token-strip 1 is unchanged and back on the shelf: the next settle removes it
    const r = await tools.update({ name: 'gpt-block', drawing: 'keep-gone' })
    expect(r.report).toMatch(/already has gpt-block 1/)
    await tools.add({ name: 'weight', drawing: 'keep-gone', new: true })
    expect(fs.existsSync(at('keep-gone/components/token-strip/1'))).toBe(false)
  })

  it('share writes nothing when the drawing already has a folder for the next version', async () => {
    await tools.add({ name: 'side-piece', drawing: 'keep-changed', new: true })
    fs.mkdirSync(at('keep-changed/components/side-piece/1'), { recursive: true })
    fs.writeFileSync(at('keep-changed/components/side-piece/1/index.js'), '// an old kept copy')
    await expect(tools.share({ name: 'side-piece', drawing: 'keep-changed' })).rejects.toThrow(/Nothing was written/)
    expect(fs.existsSync(path.join(shelf, 'side-piece'))).toBe(false)
    expect(fs.readFileSync(at('keep-changed/components/side-piece/1/index.js'), 'utf8')).toBe('// an old kept copy')
  })
})
