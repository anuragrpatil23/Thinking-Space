import { describe, expect, it } from 'vitest'
import { comparedWith, lacksOf, rankThings, type Wish } from '../rankBlock'

interface Offer { title: string; pay: number | null; trip: number | null }
const wishes: [Wish<Offer>, Wish<Offer>] = [
  { key: 'pay', label: 'Pay', valueOf: offer => offer.pay, best: 'highest', less: 'less', more: 'more', inWords: pay => `$${pay}` },
  { key: 'trip', label: 'Trip', valueOf: offer => offer.trip, best: 'lowest', less: 'nearer', more: 'further', inWords: trip => `${trip} min` },
]
const mill = { title: 'Mill', pay: 3000, trip: 50 }
const quay = { title: 'Quay', pay: 2900, trip: 20 }
const park = { title: 'Park', pay: null, trip: 5 }
const order = (offers: Offer[], second: number) => rankThings(offers, wishes, second).ranked.map(offer => offer.title)

describe('which one is best', () => {
  it('follows the slider from one wish to the other', () => {
    expect(order([quay, mill], 0)).toEqual(['Mill', 'Quay'])
    expect(order([mill, quay], 100)).toEqual(['Quay', 'Mill'])
  })

  it('lets a small difference stay small', () => {
    expect(order([mill, quay], 30)).toEqual(['Quay', 'Mill'])
  })

  it('tells two that are equal at the slider\'s end apart by the other wish', () => {
    expect(order([mill, { ...quay, pay: 3000 }], 0)).toEqual(['Quay', 'Mill'])
  })

  it('does not rank a thing that lacks a figure, and says which', () => {
    expect(rankThings([park, mill], wishes, 100)).toEqual({ ranked: [mill], lacking: [park] })
    expect(lacksOf(park, wishes)).toEqual(['pay'])
  })

  it('takes a nought for a figure, and nothing at all for an empty list', () => {
    expect(order([mill, { title: 'Home', pay: 2900, trip: 0 }], 50)).toEqual(['Home', 'Mill'])
    expect(rankThings([], wishes, 50)).toEqual({ ranked: [], lacking: [] })
  })
})

describe('why', () => {
  it('says what speaks for it first, then what does not', () => {
    expect(comparedWith(quay, mill, wishes)).toBe('30 min nearer, but $100 less than Mill')
    expect(comparedWith({ ...mill, trip: 10 }, quay, wishes)).toBe('$100 more and 10 min nearer than Quay')
    expect(comparedWith({ ...mill, trip: 20 }, quay, wishes)).toBe('$100 more than Quay')
    expect(comparedWith(quay, { ...quay, title: 'Dock' }, wishes)).toBe('the same pay and trip as Dock')
  })
})
