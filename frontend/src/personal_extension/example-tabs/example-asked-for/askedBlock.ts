import { defineTabCollectionOrch, defineTabLogOrch, tabField, type TabLogRowBlock, type TabRecordBlock } from '@/components/kit/DataKit'

// What is kept, and where:
//
//   Example-tabs/Asked for/
//     requests/….md     one note per thing people asked for: where it stands, and what you think of it
//     people/….md       one note per person: where they work, how to reach them, whether they left
//     voices.csv        a line each time somebody asked: who, when, where, in their own words, and
//                       what you wrote back when it shipped
//
// Counts are never kept. Forty-one requests from fourteen people is read from the lines each time.

export const TAB = 'example-asked-for'
export const FOLDER = 'Example-tabs/Asked for'

export const STATES = ['open', 'building', 'shipped', 'not-now'] as const
export const STATE_NAMES: Record<(typeof STATES)[number], string> = { open: 'Not decided', building: 'Being built', shipped: 'Shipped', 'not-now': 'Not now' }

export const requests = defineTabCollectionOrch({
  tab: TAB, name: 'requests', folder: `${FOLDER}/requests`,
  fields: {
    state: tabField.choice(STATES),
    shipped: tabField.date(),
    /** Where it is worked on: a branch, a page, an address. */
    link: tabField.text(),
    /** What some of them describe that is not what they ask for: "no-shows". */
    underneath: tabField.text(),
  },
})
export type Request = TabRecordBlock<typeof requests.fields>

export const people = defineTabCollectionOrch({
  tab: TAB, name: 'people', folder: `${FOLDER}/people`,
  fields: { place: tabField.text(), address: tabField.text(), since: tabField.date(), left: tabField.date() },
})
export type Person = TabRecordBlock<typeof people.fields>

export const SOURCES = ['mail', 'call', 'issue'] as const
export const SOURCE_NAMES: Record<(typeof SOURCES)[number], string> = { mail: 'Mail', call: 'Your call notes', issue: 'GitHub issue' }

export const voices = defineTabLogOrch({
  tab: TAB, name: 'voices', path: `${FOLDER}/voices.csv`,
  columns: {
    /** Empty until the person says which request it is. */
    request: tabField.text(),
    person: tabField.text(),
    /** Whoever wrote, as the mail or the issue names them, for one that is not in `people` yet. */
    from: tabField.text(),
    day: tabField.date(),
    source: tabField.choice(SOURCES),
    /** The mail's id or the issue's number, so nothing is brought in twice. */
    ref: tabField.text(),
    quote: tabField.text(),
    /** The words of theirs that describe what is underneath the request. */
    part: tabField.text(),
    reply: tabField.text(),
    copied: tabField.date(),
    told: tabField.date(),
    /** True for one that turned out not to be a request. Kept, so it is not brought in again. */
    dismissed: tabField.boolean(),
  },
})
export type Voice = TabLogRowBlock<typeof voices.columns>

/** What the person connects, kept with the tab's settings. Nothing is read until one is filled in. */
export const CONNECT = { repo: '', mail: '' }
export type Connect = typeof CONNECT
export const GITHUB_KEY = 'github'
export const GITHUB_SITE = 'api.github.com'
