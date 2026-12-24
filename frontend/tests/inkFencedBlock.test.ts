import { describe, expect, it } from 'vitest'
import {
  joinInkFencedBlock,
  splitInkFencedBlock,
} from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'

const stroke = (id: string, anchor: string): InkStroke => ({
  id,
  anchorText: anchor,
  anchorContext: 'ctx',
  type: 'freedraw',
  x: -10,
  y: 20,
  width: 12,
  height: 8,
  strokeColor: '#000',
  strokeWidth: 2,
  opacity: 100,
  simulatePressure: false,
  createdAt: 1700000000000,
  points: [
    [0, 0],
    [12, 8],
  ],
  pressures: [0.5, 0.6],
})

describe('inkFencedBlock', () => {
  it('returns body unchanged when no ink fence present', () => {
    const md = '# Title\n\nA paragraph.\n'
    const { body, strokes } = splitInkFencedBlock(md)
    expect(strokes).toHaveLength(0)
    expect(body).toBe(md) // no fence → source returned byte-for-byte
  })

  it('extracts strokes from a trailing ```ink``` fence', () => {
    const s = stroke('s_1', 'A line')
    const md = joinInkFencedBlock('# Title\n\nA line', [s])
    const { body, strokes } = splitInkFencedBlock(md)
    expect(body).toBe('# Title\n\nA line')
    expect(strokes).toHaveLength(1)
    expect(strokes[0].id).toBe('s_1')
    expect(strokes[0].anchorText).toBe('A line')
  })

  it('round-trips multiple strokes', () => {
    const a = stroke('s_a', 'first')
    const b = stroke('s_b', 'second')
    const md = joinInkFencedBlock('body', [a, b])
    const { strokes } = splitInkFencedBlock(md)
    expect(strokes.map((s) => s.id)).toEqual(['s_a', 's_b'])
  })

  it('stores anchors once and each stroke on its own line for clean diffs', () => {
    const md = joinInkFencedBlock('body', [stroke('s_a', 'x'), stroke('s_b', 'y')])
    const fenceMatch = md.match(/```ink\n([\s\S]*?)\n```/)
    expect(fenceMatch).not.toBeNull()
    const inner = fenceMatch![1]
    expect(inner).toContain('"version":2')
    expect(inner).toContain('"anchors"')
    expect(inner).toContain('"anchorId":"a_1"')
    expect(inner.split('\n').length).toBe(7)
  })

  it('omits the fence entirely when strokes are empty', () => {
    const md = joinInkFencedBlock('# Title\n\nBody', [])
    expect(md).not.toContain('```ink')
    expect(md).toBe('# Title\n\nBody\n')
  })

  it('leaves a malformed ink payload in the body, so that no new stroke replaces it', () => {
    const md = '# Title\n\nBody\n\n```ink\n{not json\n```\n'
    const { body, strokes } = splitInkFencedBlock(md)
    expect(strokes).toHaveLength(0)
    expect(body).toBe(md)
  })

  it('does not strip a mid-document ```ink``` block', () => {
    const md = '# Title\n\n```ink\n{"strokes":[]}\n```\n\nTrailing prose.\n'
    const { body, strokes } = splitInkFencedBlock(md)
    expect(strokes).toHaveLength(0)
    expect(body).toContain('```ink')
    expect(body).toContain('Trailing prose.')
  })

  it('words added after the ink stay, and so does the ink, stroke after stroke', () => {
    const draw = (text: string, id: string) => {
      const { body, strokes } = splitInkFencedBlock(text)
      return joinInkFencedBlock(body, [...strokes, stroke(id, 'A line')])
    }
    const added = `${draw('A line\n', 's_1')}\nAdded by an agent.\n`
    const note = draw(draw(added, 's_2'), 's_3')
    expect(splitInkFencedBlock(note).body).toBe('A line\n\nAdded by an agent.')
    expect(splitInkFencedBlock(note).strokes.map(({ id }) => id)).toEqual(['s_1', 's_2', 's_3'])
    // As the version before this one left it: a second block after the words
    const two = `${added}\n${joinInkFencedBlock('', [stroke('s_9', 'A line')])}`
    expect(splitInkFencedBlock(two).strokes.map(({ id }) => id)).toEqual(['s_1', 's_9'])
    expect(splitInkFencedBlock(two).body).toContain('Added by an agent.')
    expect(splitInkFencedBlock(two.replace(/\n/g, '\r\n')).strokes).toHaveLength(2)
  })

  it('ink that cannot be read, or is of a later version, is never written over', () => {
    for (const ink of ['{ half a fi', '{"version":3,"strokes":[]}']) {
      const { body, strokes } = splitInkFencedBlock(`Words\n\n\`\`\`ink\n${ink}\n\`\`\`\n`)
      expect(strokes).toEqual([])
      expect(joinInkFencedBlock(body, [stroke('new', 'Words')])).toContain(ink)
    }
  })
})
