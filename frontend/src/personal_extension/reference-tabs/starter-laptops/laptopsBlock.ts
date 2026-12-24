import { formatTabMoneyBlock, formatTabNumberBlock } from '@/kit/UIKit'
import { defineTabThingsOrch, tabField, type TabRecordBlock } from '@/kit/DataKit'
import type { Wish } from './rankBlock'

// What is kept of a laptop, and what is wished of one. For other things, change this file and the
// words on the pages; the ranking and the slider follow from WISHES.
//
//   personal-tabs/starter-laptops/laptops/fieldbook-13-4f2a/
//     fieldbook-13-4f2a.md   the fields below, and notes about it
//     photos/                its photos; `photo` names the one shown

export const TAB = 'starter-laptops'

/** The currency the person pays in. */
const CURRENCY = 'USD'

export const STAGES = ['to-try', 'tried', 'shortlist'] as const
export type Stage = (typeof STAGES)[number]
export const STAGE_LABEL: Record<Stage, string> = { 'to-try': 'To try', tried: 'Tried', shortlist: 'Shortlist' }

export const laptops = defineTabThingsOrch({
  tab: TAB,
  name: 'laptops',
  fields: {
    maker: tabField.text(),
    price: tabField.number(),
    /** In kilograms. */
    weight: tabField.number(),
    stage: tabField.choice(STAGES),
    likes: tabField.list(),
    dislikes: tabField.list(),
    photo: tabField.text(),
    /** Why it was set aside, in the person's words. */
    aside_because: tabField.text(),
  },
})
export type Laptop = TabRecordBlock<typeof laptops.fields>

/** The two figures it is chosen by. The slider weighs the first against the second. */
export const WISHES: [Wish<Laptop>, Wish<Laptop>] = [
  { key: 'price', label: 'Price', valueOf: laptop => laptop.price, best: 'lowest', less: 'cheaper', more: 'dearer', inWords: price => formatTabMoneyBlock(price, CURRENCY, 0) },
  { key: 'weight', label: 'Weight', valueOf: laptop => laptop.weight, best: 'lowest', less: 'lighter', more: 'heavier', inWords: weight => `${formatTabNumberBlock(weight)} kg` },
]

/** How much the second wish counts, in percent; the first has the rest. */
export const SETTINGS = { second_counts: 30 }

export const photosFolderOf = (laptop: Laptop) => `${laptop.path.slice(0, laptop.path.lastIndexOf('/'))}/photos`
export const photoPathOf = (laptop: Laptop) => (laptop.photo ? `${photosFolderOf(laptop)}/${laptop.photo}` : null)
/** "$1,099 · 1.2 kg", with what is known. */
export const figuresOf = (laptop: Laptop) => WISHES.map(wish => ({ wish, value: wish.valueOf(laptop) })).filter(({ value }) => value !== null).map(({ wish, value }) => wish.inWords(value!)).join(' · ')
