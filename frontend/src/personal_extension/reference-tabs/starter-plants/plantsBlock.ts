import { shiftTabDayBlock, toTabDayBlock } from '@/kit/UIKit'
import { defineTabThingsOrch, loadTabLogOrch, loadTabThingsOrch, tabField, tabThingJournalOrch, tabThingLogOrch, type TabRecordBlock, type TabUnreadableFileBlock } from '@/kit/DataKit'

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

/** `days`: the last day each plant was watered, by its id. One whose log cannot be read has none there: it is not known, which is not "never". */
export interface LastWatered { days: Record<string, string | null>; unreadable: TabUnreadableFileBlock[] }

export async function lastWateredDays(): Promise<LastWatered> {
  const garden = await loadTabThingsOrch(plants)
  const logs = await Promise.all(garden.map(async plant => ({ id: plant.id, log: await loadTabLogOrch(wateringOf(plant.id)) })))
  return {
    days: Object.fromEntries(logs.filter(({ log }) => log.unreadable.length === 0).map(({ id, log }) => [id, daysOf(log.rows).pop() ?? null])),
    unreadable: logs.flatMap(({ log }) => log.unreadable),
  }
}

/** Where a page listens for those days: a watering from another device, or from Home, is read as soon as its file is here. */
export const LAST_WATERED = { tab: TAB, name: 'last-watered', load: lastWateredDays, watch: `personal-tabs/${TAB}` }

/** One plant's care journal. */
export const careOf = (plantId: string) => tabThingJournalOrch(plants, plantId, 'care')

/** The day a plant is next due, from the last day it was watered. Never watered: due today. */
export function nextWaterDay(plant: Plant, lastWatered: string | null): string {
  return lastWatered ? shiftTabDayBlock(lastWatered, Math.max(1, plant.every_days ?? 7)) : toTabDayBlock()
}

export const photosFolderOf = (plant: Plant) => `${plant.path.slice(0, plant.path.lastIndexOf('/'))}/photos`
export const photoPathOf = (plant: Plant) => (plant.photo ? `${photosFolderOf(plant)}/${plant.photo}` : null)
