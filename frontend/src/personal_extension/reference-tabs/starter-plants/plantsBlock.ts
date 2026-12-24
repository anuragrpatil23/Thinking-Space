import { toTabDayBlock, parseTabDayBlock } from '@/kit/UIKit'
import { defineTabThingsOrch, loadTabLogRowsOrch, loadTabThingsOrch, tabField, tabThingJournalOrch, tabThingLogOrch, type TabRecordBlock } from '@/kit/DataKit'

// How a plant is stored. A plant is a THING: it owns a folder, because more
// than one kind of fact gathers around it, each written at its own rhythm.
// One fact, one file:
//
//   personal-tabs/starter-plants/plants/boston-fern-4f2a/
//     boston-fern-4f2a.md   what the plant is (the fields below) and notes about it
//     watering.csv          one row for each day it was watered, never two for a day
//     care.md               dated entries: what was done or decided, only ever added to
//     photos/               its photos, as they were given; `photo` names the one shown
//
// A plant is never removed, only set aside: its folder is its history.

export const TAB = 'starter-plants'

export const plants = defineTabThingsOrch({
  tab: TAB,
  name: 'plants',
  fields: {
    room: tabField.text(),
    /** Water it every this many days. */
    every_days: tabField.number(7),
    /** The file in its photos folder that is shown. A name and not a path, so that the folder can move. */
    photo: tabField.text(),
  },
})
export type Plant = TabRecordBlock<typeof plants.fields>

/** One plant's watering days. `key: 'day'` keeps it to one row a day. */
export const wateringOf = (plantId: string) =>
  tabThingLogOrch(plants, plantId, { name: 'watering', columns: { day: tabField.date(), note: tabField.text() }, key: 'day' })

/** The days in a log's rows, oldest first. */
export const daysOf = (rows: readonly { day: string | null }[]) => rows.map(row => row.day).filter((day): day is string => day !== null).sort()

/** The last day each plant was watered, by its id, read from each one's own log. */
export async function lastWateredDays(): Promise<Record<string, string | null>> {
  const garden = await loadTabThingsOrch(plants)
  return Object.fromEntries(await Promise.all(garden.map(async plant => [plant.id, daysOf(await loadTabLogRowsOrch(wateringOf(plant.id))).pop() ?? null] as const)))
}

/** Where a page listens for those days: a watering from another device, or from Home, is read as soon as its file is here. */
export const LAST_WATERED = { tab: TAB, name: 'last-watered', load: lastWateredDays, watch: `personal-tabs/${TAB}` }

/** One plant's care journal. */
export const careOf = (plantId: string) => tabThingJournalOrch(plants, plantId, 'care')

/** The day a plant is next due, from the last day it was watered. Never watered: due today. */
export function nextWaterDay(plant: Plant, lastWatered: string | null): string {
  const last = parseTabDayBlock(lastWatered)
  if (!last) return toTabDayBlock()
  last.setDate(last.getDate() + Math.max(1, plant.every_days ?? 7))
  return toTabDayBlock(last)
}

export const daysBetween = (from: string, to: string) => Math.round(((parseTabDayBlock(to)?.getTime() ?? 0) - (parseTabDayBlock(from)?.getTime() ?? 0)) / 86_400_000)

export const photosFolderOf = (plant: Plant) => `${plant.path.slice(0, plant.path.lastIndexOf('/'))}/photos`
export const photoPathOf = (plant: Plant) => (plant.photo ? `${photosFolderOf(plant)}/${plant.photo}` : null)
