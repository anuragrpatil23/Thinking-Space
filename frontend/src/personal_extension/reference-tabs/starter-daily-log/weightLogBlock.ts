import { defineTabLogOrch, tabField, type TabLogRowBlock } from '@/components/kit/DataKit'

// How an entry is stored: one line of a CSV file, because there will be
// hundreds of them and each is only a day and a number.
//
//   personal-tabs/starter-daily-log/weight.csv
//   id,day,kg,note
//   row-8k2d,2026-12-01,70.5,
//   row-1x9q,2026-12-02,70.1,after a long run
//
// (A set of things that each deserve their own notes would be records
// instead: see the reading-list starter.)

export const weightLog = defineTabLogOrch({
  tab: 'starter-daily-log',
  name: 'weight',
  columns: {
    day: tabField.date(),
    kg: tabField.number(),
    note: tabField.text(),
  },
})

export type WeightEntry = TabLogRowBlock<typeof weightLog.columns>

/** The tab's own choices, kept in the vault so they are the same on every device. */
export const WEIGHT_SETTINGS_DEFAULTS: { goalKg: number | null; range: '30' | '90' | 'all' } = { goalKg: null, range: '90' }

/** Entries that have both a day and a number, oldest first. The rest cannot be charted. */
export function usableEntries(rows: WeightEntry[]): Array<WeightEntry & { day: string; kg: number }> {
  return rows
    .filter((row): row is WeightEntry & { day: string; kg: number } => row.day !== null && row.kg !== null)
    .sort((a, b) => a.day.localeCompare(b.day))
}
