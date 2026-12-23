import type { ToneBlock } from '@/components/kit/UIKit'
import { defineTabCollectionOrch, defineTabLogOrch, tabField, type TabLogRowBlock, type TabRecordBlock } from '@/components/kit/DataKit'

// What is kept, and where:
//
//   Example-tabs/Interviews/
//     interviews/p07.md    one note per person: who they are (never a name), and the transcript as its text
//     themes/….md          one note per theme: its colour, and what belongs in it
//     passages.csv         a line per marked passage: whose, which theme, the words themselves
//     chapters/….md        what is being written, as an ordinary note
//     claims.csv           which theme stands behind which sentence
//
// A passage is kept as its words and roughly where they were, so correcting a typo higher up in a
// transcript does not move every mark below it. It never points at a line number.

export const TAB = 'example-interviews'
export const FOLDER = 'Example-tabs/Interviews'

/** `withdrawn`: asked to be left out, still in. `out`: in no page and no count. */
export const CONSENTS = ['given', 'withdrawn', 'out'] as const

export const interviews = defineTabCollectionOrch({
  tab: TAB, name: 'interviews', folder: `${FOLDER}/interviews`,
  fields: {
    who: tabField.text(),
    /** What people are compared by: a ward, a school, a year. */
    group: tabField.text(),
    recorded: tabField.date(),
    minutes: tabField.number(),
    read_twice: tabField.boolean(),
    consent: tabField.choice(CONSENTS),
  },
})
export type Interview = TabRecordBlock<typeof interviews.fields>

export const TONES = ['blue', 'teal', 'violet', 'orange', 'rose', 'indigo', 'lime', 'fuchsia', 'cyan', 'brown'] as const satisfies readonly ToneBlock[]

export const themes = defineTabCollectionOrch({
  tab: TAB, name: 'themes', folder: `${FOLDER}/themes`,
  fields: { tone: tabField.choice(TONES), about: tabField.text() },
})
export type Theme = TabRecordBlock<typeof themes.fields>

export const passages = defineTabLogOrch({
  tab: TAB, name: 'passages', path: `${FOLDER}/passages.csv`,
  columns: {
    interview: tabField.text(),
    theme: tabField.text(),
    quote: tabField.text(),
    /** Where in the transcript it was when marked: it tells two identical phrases apart. */
    near: tabField.number(),
    /** Someone who says the reverse of the theme is evidence too, and is counted apart. */
    stance: tabField.choice(['says', 'opposite'] as const),
    /** `proposed` by the AI on this Mac, until the person says yes or no. A no is kept, so it is not proposed again. */
    state: tabField.choice(['agreed', 'proposed', 'declined'] as const),
    why: tabField.text(),
  },
})
export type Passage = TabLogRowBlock<typeof passages.columns>

export const chapters = defineTabCollectionOrch({ tab: TAB, name: 'chapters', folder: `${FOLDER}/chapters`, fields: {} })
export type Chapter = TabRecordBlock<typeof chapters.fields>

export const claims = defineTabLogOrch({
  tab: TAB, name: 'claims', path: `${FOLDER}/claims.csv`,
  columns: { chapter: tabField.text(), sentence: tabField.text(), theme: tabField.text() },
})
export type Claim = TabLogRowBlock<typeof claims.columns>

export const inStudy = (interview: Interview) => interview.consent !== 'out'
export const byName = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, undefined, { numeric: true })
