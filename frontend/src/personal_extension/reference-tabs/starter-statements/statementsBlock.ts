import { defineTabLogOrch, tabField, type TabLogRowBlock } from '@/components/kit/DataKit'

// What is kept. The files themselves are never changed: what was read from them is beside them.
//
//   personal-tabs/starter-statements/
//     files/       what was dropped or came by mail, as it came
//     lines.csv    one row a line of a statement
//     read.csv     one row a file: how many lines it gave, or why it gave none
//     mails.csv    which mails were brought in, so none is fetched twice
//     made/        the workbooks made from the lines

export const TAB = 'starter-statements'
export const FILES = `personal-tabs/${TAB}/files`
export const MADE = `personal-tabs/${TAB}/made`

export const lines = defineTabLogOrch({
  tab: TAB,
  name: 'lines',
  columns: {
    /** What tells one line from another (keyOf below), so the same line is not kept twice. */
    line: tabField.text(),
    day: tabField.date(),
    account: tabField.text(),
    what: tabField.text(),
    amount: tabField.number(),
    /** The file it was first read from */
    file: tabField.text(),
  },
  key: 'line',
})
export type Line = TabLogRowBlock<typeof lines.columns>

export const filesRead = defineTabLogOrch({
  tab: TAB,
  name: 'read',
  columns: {
    /** The file, and for one inside a zip its name after a "#" */
    file: tabField.text(),
    found: tabField.number(),
    fresh: tabField.number(),
    /** Why it gave nothing, in words for the person. Empty when it was read. */
    why: tabField.text(),
    locked: tabField.boolean(),
  },
  key: 'file',
})
export type FileRead = TabLogRowBlock<typeof filesRead.columns>
/** Where it is: the file itself, or the zip it is in. */
export const pathOf = (read: Pick<FileRead, 'file'>) => `${FILES}/${read.file.split('#')[0]}`

export const mails = defineTabLogOrch({
  tab: TAB,
  name: 'mails',
  columns: { mail: tabField.text(), subject: tabField.text(), filed: tabField.boolean() },
  key: 'mail',
})

export const CHOICES: { label: string; grouping: 'region' | 'indian' } = { label: '', grouping: 'region' }
/** What a mail is marked with once the person says so. */
export const FILED = 'Filed'
