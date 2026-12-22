// @vitest-environment node
import { crc32, deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { DRAWING_BLANK_BELOW_BLOCK, drawingReportBlock, drawnShareBlock, overlappingDrawingTextsBlock, readPngBlock, type DrawingCheckFindings } from '@/services/lego_blocks/units/drawingCheckBlock'
import { runDrawingCapabilityBlock } from '@/services/lego_blocks/units/drawingCapabilityBlock'
import { resolveCommandShortcut } from '../scripts/agent/capabilityRunner'

const text = (t: string, x0: number, y0: number, x1: number, y1: number) => ({ text: t, lines: [{ x0, y0, x1, y1 }], cut: false })

function png(w: number, h: number, at: (x: number, y: number) => [number, number, number]): Uint8Array {
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3)
  const chunk = (kind: string, body: Buffer) => { const b = Buffer.concat([Buffer.from(kind), body]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(body.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

describe('what counts as a fault', () => {
  it('finds letters on letters, not boxes that touch', () => {
    expect(overlappingDrawingTextsBlock([text('a', 0, 0, 50, 20), text('b', 40, 5, 90, 25)])).toEqual(['"a" and "b"'])
    expect(overlappingDrawingTextsBlock([text('a', 0, 0, 50, 20), text('b', 0, 17, 50, 37)])).toEqual([])
    expect(overlappingDrawingTextsBlock([text('a', 0, 0, 50, 20), text('b', 40, 5, 90, 25)], ['0,1'])).toEqual([])
  })
  it('tells an empty stage from a dark one with a few faint lights', () => {
    expect(drawnShareBlock(readPngBlock(png(200, 100, () => [4, 4, 8])))).toBe(0)
    const faint = drawnShareBlock(readPngBlock(png(200, 100, (x, y) => (x % 40 === 0 && y % 25 === 0 ? [20, 24, 40] : [4, 4, 8]))))
    expect(faint).toBeGreaterThan(DRAWING_BLANK_BELOW_BLOCK)
    // a border round an empty stage is the page's, not something drawn
    expect(drawnShareBlock(readPngBlock(png(200, 100, (x, y) => (x === 0 || y === 0 || x === 199 || y === 99 ? [90, 90, 90] : [4, 4, 8]))))).toBe(0)
  })
  it('says a fault once, with every place it was seen, and own-server requests as a fact', () => {
    const shot = (at: string, theme: 'light' | 'dark') => ({ at, theme, file: '', overlaps: ['"a" and "b"'], cut: [], blank: false })
    const f: DrawingCheckFindings = { name: 'x', size: '1 x 1', folder: '/f', sheet: '/f/s.png', moments: 2, handshake: true, shots: [shot('step 1', 'light'), shot('step 1', 'dark'), shot('step 2', 'light')], errors: [], network: [{ url: 'http://me/api', times: 3, own: true }], slow: [], speed: null, notes: [], gpu: '' }
    const said = drawingReportBlock(f)
    expect(said).toContain('Found 1:\n- words on each other at step 1; step 2: "a" and "b"')
    expect(said).toContain('asked its own server 3 times')
    const less = drawingReportBlock({ ...f, missing: ['https://x/three.js'], unseen: ['Next step', 'Run'] })
    expect(less).toContain('https://x/three.js')
    expect(less).toContain('Next step, Run')
  })
})

describe('the command', () => {
  it('reads the spaced form and the name with no flag', () => {
    expect(resolveCommandShortcut('drawing', ['new', 'jet-engine', '--to', 'x'])).toMatchObject({ command: 'drawing.new', args: ['--name', 'jet-engine', '--to', 'x'] })
    expect(resolveCommandShortcut('drawing.check', ['--name', 'a'])).toMatchObject({ command: 'drawing.check', args: ['--name', 'a'] })
    // every form a session has typed: flags before the word, after the name, or the dotted name
    expect(resolveCommandShortcut('drawing', ['--to', 'x', 'new', 'jet-engine'])).toMatchObject({ command: 'drawing.new', args: ['--name', 'jet-engine', '--to', 'x'] })
    expect(resolveCommandShortcut('drawing', ['build', 'a', '--kit', 'latest'])).toMatchObject({ command: 'drawing.build', args: ['--name', 'a', '--kit', 'latest'] })
    expect(resolveCommandShortcut('drawing', ['--quick', 'check', 'a'])).toMatchObject({ command: 'drawing.check', args: ['--name', 'a', '--quick'] })
    expect(resolveCommandShortcut('drawing.new', ['a', '--to', 'x'])).toMatchObject({ command: 'drawing.new', args: ['--name', 'a', '--to', 'x'] })
    expect(resolveCommandShortcut('skill', ['list'])).toMatchObject({ command: 'skill.list', args: [] })
    expect(resolveCommandShortcut('done', ['--uuid', 'x']).command).toBe('task.update_status')
  })
  it('is refused where no command line registered the tools, as in the app', async () => {
    await expect(runDrawingCapabilityBlock('drawing.build', { name: 'x' })).rejects.toThrow(/command line/)
  })
})
