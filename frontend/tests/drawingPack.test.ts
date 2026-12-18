// @vitest-environment node
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { drawingPackageOfUrlBlock, packDrawingBlock } from '@/services/lego_blocks/units/drawingPackBlock'
import { readTgzBlock } from '@/services/lego_blocks/integrations/npmPackageCacheBlock'

const bytes = (s: string) => new TextEncoder().encode(s)
const pack = (html: string, files: Record<string, string> = {}, packages: Record<string, string> = {}) => packDrawingBlock({
  html,
  readLocal: async (p) => (p in files ? bytes(files[p]) : null),
  readPackage: async ({ name, version, path }) => {
    const at = path || 'build/main.js', body = packages[`${name}@${version}/${at}`]
    if (body === undefined) throw new Error(`${name}@${version} has no file ${at}.`)
    return { path: at, bytes: bytes(body) }
  },
})
const map = (imports: Record<string, string>) => `<script type="importmap">${JSON.stringify({ imports })}</script>`
const cdn = 'https://cdn.jsdelivr.net/npm/three@0.187.0/'

describe('packing a drawing', () => {
  it('gives an older page what build.py gave it, letter for letter', async () => {
    const page = '<title>Old</title>\n<script src="https://cdn.example/three.min.js"></script>\n<script>\nconst D = window.__DATA__\n</script>'
    const { html } = await pack(page, { '../shared/three.min.js': 'var THREE="</script>"', 'data.json': '{"a":"</b>"}' })
    expect(html).toBe('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n</head>\n<body>\n'
      + '<title>Old</title>\n<script>\nvar THREE="<\\/script>"\n</script>\n<script>window.__DATA__={"a":"<\\/b>"};</script>\n<script>\nconst D = window.__DATA__\n</script>\n</body>\n</html>\n')
  })

  it('carries modules, once each, under names the browser can find', async () => {
    const page = `<!doctype html><html>${map({ three: cdn + 'build/three.js', 'three/addons/': cdn + 'examples/jsm/' })}<script type="module">import * as THREE from 'three'\nimport { Orbit } from 'three/addons/Orbit.js'\nimport { part } from './part.js'\nconst later = () => import("./part.js")</script></html>`
    const { html, packages } = await pack(page, { 'part.js': "import 'three'\nexport const part = '</script>'" }, {
      'three@0.187.0/build/three.js': "export * from './core.js'", 'three@0.187.0/build/core.js': 'export const REV = 1', 'three@0.187.0/examples/jsm/Orbit.js': "import 'three'\nexport class Orbit {}",
    })
    expect(packages).toEqual(['three@0.187.0'])
    expect([...html.matchAll(/data-module="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(['page/part.js', 'three@0.187.0/build/core.js', 'three@0.187.0/build/three.js', 'three@0.187.0/examples/jsm/Orbit.js'])
    expect(html).toContain("import * as THREE from 'three@0.187.0/build/three.js'")
    expect(html).toContain('import("page/part.js")')
    expect(html).not.toContain('cdn.jsdelivr')
    // the module's own "</script>" must not end the block it travels in
    expect(html).toContain("export const part = '<~kit~/script>'")
    expect(html.indexOf('data-module')).toBeLessThan(html.indexOf('type="module"'))
  })

  it('puts files named in quotes inside, and leaves other words alone', async () => {
    const { html } = await pack(`<script>load('sky.png'); say("v1.5 of it"); get('gone.png')</script><img src="sky.png"><style>a{background:url(sky.png)}</style>`, { 'sky.png': 'x' })
    expect(html).toContain("load('data:image/png;base64,eA==')")
    expect(html).toContain('say("v1.5 of it"); get(\'gone.png\')')
    expect(html).toContain('<img src="data:image/png;base64,eA==">')
    expect(html).toContain('url(data:image/png;base64,eA==)')
  })

  it('takes a page with no library, and says what stays outside instead of refusing', async () => {
    const { html, notes } = await pack('<!doctype html><html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=X"><canvas></canvas><script>draw()</script></html>')
    expect(html).toContain('<script>draw()</script>')
    expect(notes[0]).toMatch(/Google Fonts stay outside/)
  })

  it('says in plain words what is missing', async () => {
    await expect(pack('<script type="module">import "three"</script>')).rejects.toThrow(/Add it to the import map/)
    expect(() => drawingPackageOfUrlBlock('https://cdn.jsdelivr.net/npm/three@latest/build/three.js')).toThrow(/Write it whole/)
  })

  it('knows the npm file behind each kind of link', () => {
    expect(drawingPackageOfUrlBlock('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js')).toEqual({ name: 'three', version: '0.128.0', path: 'build/three.min.js' })
    expect(drawingPackageOfUrlBlock('https://unpkg.com/@a/b@1.2.3/x/y.js')).toEqual({ name: '@a/b', version: '1.2.3', path: 'x/y.js' })
    expect(drawingPackageOfUrlBlock('https://example.com/three@1.2.3.js')).toBeNull()
  })

  it('says what takes up the room', async () => {
    const { html, parts } = await pack('<script>const D = window.__DATA__</script>', { 'data.json': JSON.stringify('x'.repeat(5000)) })
    expect(parts.find((p) => p.name === 'data.json')!.bytes).toBe(5002)
    expect(parts.reduce((a, p) => a + p.bytes, 0)).toBe(bytes(html).length)
  })

  it('counts a font a linked stylesheet packs, under its package', async () => {
    const font = 'F'.repeat(30000), css = "@font-face{font-family:P;src:url(./files/p.woff2) format('woff2')}"
    const { html, parts } = await pack('<!doctype html><html><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5.2.8/latin-400.css"><p>x</p></html>', {}, {
      '@fontsource/ibm-plex-sans@5.2.8/latin-400.css': css, '@fontsource/ibm-plex-sans@5.2.8/files/p.woff2': font,
    })
    expect(html).toContain('data:font/woff2;base64,')
    expect(parts.find((p) => p.name === '@fontsource/ibm-plex-sans@5.2.8')!.bytes).toBeGreaterThan(40000)
    expect(parts.reduce((a, p) => a + p.bytes, 0)).toBeLessThanOrEqual(bytes(html).length)
  })
})

it('reads the files of an npm package', () => {
  const body = Buffer.from('export const a = 1'), head = Buffer.alloc(512)
  head.write('package/build/a.js', 0); head.write(body.length.toString(8).padStart(11, '0'), 124); head.write('0', 156)
  const file = Buffer.concat([body, Buffer.alloc(512 - body.length)])
  expect(Buffer.from(readTgzBlock(gzipSync(Buffer.concat([head, file, Buffer.alloc(1024)]))).get('build/a.js')!).toString()).toBe('export const a = 1')
})
