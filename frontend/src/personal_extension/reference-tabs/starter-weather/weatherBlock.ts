import { defineTabThingsOrch, tabField, tabThingLogOrch, type TabLogRowBlock, type TabRecordBlock } from '@/components/kit/DataKit'
import { fetchTabWebJsonOrch } from '@/components/kit/ServiceKit'

// What a city is, what is kept of its weather, and how the forecast site's answers are read.
//
//   personal-tabs/starter-weather/cities/lisbon-4f2a/
//     lisbon-4f2a.md   where it is (the fields below)
//     days.csv         one row a day: the last forecast given for it, kept after the day is past
//
// The site is Open-Meteo: free, and it needs no key.

export const cities = defineTabThingsOrch({
  tab: 'starter-weather',
  name: 'cities',
  fields: {
    region: tabField.text(),
    latitude: tabField.number(),
    longitude: tabField.number(),
    /** "America/Chicago": which day it is there */
    timezone: tabField.text(),
  },
})
export type City = TabRecordBlock<typeof cities.fields>

const DAY_COLUMNS = { day: tabField.date(), high: tabField.number(), low: tabField.number(), rain: tabField.number(), sky: tabField.text() }
/** One city's days. `key: 'day'`: a newer forecast for a day replaces the older one. */
export const daysOf = (cityId: string) => tabThingLogOrch(cities, cityId, { name: 'days', columns: DAY_COLUMNS, key: 'day' })
export type WeatherDay = TabLogRowBlock<typeof DAY_COLUMNS>

/** Today in the city, which is not always today here: the forecast counts days as the city does. */
export function cityToday(city: Pick<City, 'timezone'>, now = new Date()): string {
  // Swedish writes a day as the files do: 2026-12-22
  return new Intl.DateTimeFormat('sv-SE', { timeZone: city.timezone || undefined }).format(now)
}

/** The site's weather codes (WMO), in a word. */
export function skyWord(code: number | null | undefined): string {
  if (code === null || code === undefined) return ''
  if (code === 0) return 'Clear'
  if (code <= 2) return 'Partly cloudy'
  if (code === 3) return 'Cloudy'
  if (code <= 48) return 'Fog'
  if (code <= 57) return 'Drizzle'
  if (code <= 67) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code <= 82) return 'Showers'
  if (code <= 86) return 'Snow showers'
  return 'Thunderstorm'
}

export interface ForecastAnswer {
  daily?: {
    time?: string[]
    temperature_2m_max?: Array<number | null>
    temperature_2m_min?: Array<number | null>
    precipitation_probability_max?: Array<number | null>
    weather_code?: Array<number | null>
  }
}

/** The answer as rows to save. An answer in another shape is an error, never an empty week. */
export function forecastRows(answer: ForecastAnswer) {
  const { daily } = answer
  if (!daily?.time?.length) throw new Error('The forecast came back without any days.')
  return daily.time.map((day, i) => ({
    day,
    high: daily.temperature_2m_max?.[i] ?? null,
    low: daily.temperature_2m_min?.[i] ?? null,
    rain: daily.precipitation_probability_max?.[i] ?? null,
    sky: skyWord(daily.weather_code?.[i]),
  }))
}

export const forecastUrl = (city: Pick<City, 'latitude' | 'longitude'>) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}`
  + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=7'

export interface FoundCity { title: string; region: string; latitude: number; longitude: number; timezone: string }

/** Places with this name, the best known first. */
export async function findCities(name: string): Promise<FoundCity[]> {
  const answer = await fetchTabWebJsonOrch<{ results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string }> }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=6&name=${encodeURIComponent(name.trim())}`,
  )
  return (answer.results ?? []).map(place => ({
    title: place.name,
    region: [place.admin1, place.country].filter(Boolean).join(', '),
    latitude: place.latitude,
    longitude: place.longitude,
    timezone: place.timezone ?? '',
  }))
}
