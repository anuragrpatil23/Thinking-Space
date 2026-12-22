import { describe, expect, it } from 'vitest'
import { cityToday, forecastRows, skyWord } from '../weatherBlock'

// An answer as Open-Meteo gives it, cut to two days.
const answer = { daily: { time: ['2026-12-22', '2026-12-23'], temperature_2m_max: [5.1, null], temperature_2m_min: [1.9, 2], precipitation_probability_max: [3, 63], weather_code: [51, 80] } }

describe('the forecast site\'s answer', () => {
  it('becomes one row a day, and a missing number stays missing', () => {
    expect(forecastRows(answer)).toEqual([
      { day: '2026-12-22', high: 5.1, low: 1.9, rain: 3, sky: 'Drizzle' },
      { day: '2026-12-23', high: null, low: 2, rain: 63, sky: 'Showers' },
    ])
  })

  it('without days is a failure, not an empty week', () => {
    expect(() => forecastRows({})).toThrow(/without any days/)
  })

  it('counts days as the city does', () => {
    const now = new Date('2026-12-22T03:00:00Z')
    expect([cityToday({ timezone: 'America/Chicago' }, now), cityToday({ timezone: 'Europe/Lisbon' }, now)]).toEqual(['2026-12-21', '2026-12-22'])
  })

  it('names the sky', () => {
    expect([0, 3, 45, 63, 73, 95, null].map(skyWord)).toEqual(['Clear', 'Cloudy', 'Fog', 'Rain', 'Snow', 'Thunderstorm', ''])
  })
})
