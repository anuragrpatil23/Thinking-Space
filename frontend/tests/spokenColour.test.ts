import { expect, it } from 'vitest'
import { spokenColourBlock } from '@/services/lego_blocks/units/spokenColourBlock'

it('says a colour in words', () => {
  const said = Object.fromEntries(['#ffffff', '#1e1e1e', '#dee2e6', '#ffc9c9', '#c92a2a', '#f03e3e', '#1864ab', '#4dabf7', '#40c057', '#ffd43b', '#fff5f5', '#a7c7e7', '#0063e1'].map(one => [one, spokenColourBlock(one)]))
  expect(said).toEqual({
    '#ffffff': 'White', '#1e1e1e': 'Very dark grey', '#dee2e6': 'Light grey', '#ffc9c9': 'Light red', '#c92a2a': 'Red', '#f03e3e': 'Red', '#1864ab': 'Dark blue',
    '#4dabf7': 'Blue', '#40c057': 'Green', '#ffd43b': 'Yellow', '#fff5f5': 'Very light red', '#a7c7e7': 'Light blue', '#0063e1': 'Blue',
  })
  expect(spokenColourBlock('transparent')).toBe('transparent')
})
