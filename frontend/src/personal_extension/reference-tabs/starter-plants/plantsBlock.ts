import { toTabDayBlock, parseTabDayBlock } from '@/kit/UIKit'
import { defineTabThingsOrch, loadTabLogRowsOrch, tabField, tabThingJournalOrch, tabThingLogOrch, type TabRecordBlock } from '@/kit/DataKit'

// How a plant is stored. A plant is a THING: it owns a folder, because more
// than one kind of fact gathers around it, each written at its own rhythm.
// One fact, one file:
//
//   personal-tabs/starter-plants/plants/boston-fern-4f2a/
//     boston-fern-4f2a.md   what the plant is (the fields below) and notes about it
//     watering.csv          one row for each day it was watered, never two for a day
//     care.md               dated entries: what was done or decided, only ever added to
//
// A plant is never removed, only set aside: its folder is its history.

export const plants = defineTabThingsOrch({
  tab: 'starter-plants',
  name: 'plants',
  fields: {
    room: tabField.text(),
    /** Water it every this many days. */
    every_days: tabField.number(7),
  },
})
export type Plant = TabRecordBlock<typeof plants.fields>

/** One plant's watering days. `key: 'day'` keeps it to one row a day. */
export const wateringOf = (plantId: string) =>
  tabThingLogOrch(plants, plantId, { name: 'watering', columns: { day: tabField.date(), note: tabField.text() }, key: 'day' })

/** The last day each plant was watered, by its id, read from each one's own log. */
export async function lastWateredDays(garden: readonly Plant[]): Promise<Record<string, string | null>> {
  return Object.fromEntries(await Promise.all(garden.map(async (plant) => {
    const rows = await loadTabLogRowsOrch(wateringOf(plant.id))
    const days = rows.map(row => row.day).filter((day): day is string => day !== null).sort()
    return [plant.id, days[days.length - 1] ?? null] as const
  })))
}

/** One plant's care journal. */
export const careOf = (plantId: string) => tabThingJournalOrch(plants, plantId, 'care')

/** The day a plant is next due, from the last day it was watered. Never watered: due today. */
export function nextWaterDay(plant: Plant, lastWatered: string | null): string {
  const last = parseTabDayBlock(lastWatered)
  if (!last) return toTabDayBlock()
  last.setDate(last.getDate() + Math.max(1, plant.every_days ?? 7))
  return toTabDayBlock(last)
}
