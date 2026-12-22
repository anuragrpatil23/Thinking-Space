import { describe, expect, it } from 'vitest'
import { nearestTextBlock } from '@/services/lego_blocks/units/nearestTextBlock'

const choices = [
  { id: 'soup', title: 'Soups', texts: ['Leek and potato soup, blended', 'Tomato soup with basil'] },
  { id: 'cake', title: 'Cakes', texts: ['Lemon cake, baked slowly', 'Apple cake with cinnamon'] },
]
describe('what a text is nearest to', () => {
  it('goes by the words it shares with what is there', () => {
    expect(nearestTextBlock('A blended soup of roast tomato', choices)).toBe('soup')
    expect(nearestTextBlock('baking an apple and lemon cake', choices)).toBe('cake')
  })
  it('says nothing for one shared word, a tie, or nothing at all', () => {
    expect(nearestTextBlock('potato', choices)).toBeNull()
    expect(nearestTextBlock('tomato basil lemon apple', choices)).toBeNull()
    expect(nearestTextBlock('how do I park here', choices)).toBeNull()
    expect(nearestTextBlock('soup of the day', [])).toBeNull()
  })
})
