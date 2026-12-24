import { describe, expect, it } from 'vitest'
import { railLabelLinesBlock } from '@/components/lego_blocks/units/RailLabelBlock'

describe('a name under a rail icon', () => {
  it('stays on one line when it fits', () => {
    expect(railLabelLinesBlock('Reading')).toEqual(['Reading'])
    expect(railLabelLinesBlock('New note')).toEqual(['New', 'note'])
  })
  it('splits where it splits by itself, never inside a word', () => {
    expect(railLabelLinesBlock('si-research')).toEqual(['si', 'research'])
    expect(railLabelLinesBlock('My Money Tracker')).toEqual(['My Money', 'Tracker'])
    expect(railLabelLinesBlock('daily_log_v2')).toEqual(['daily', 'log v2'])
  })
  it('leaves one long word whole, for the screen to end it in "…"', () => {
    expect(railLabelLinesBlock('Transactions')).toEqual(['Transactions'])
  })
})
