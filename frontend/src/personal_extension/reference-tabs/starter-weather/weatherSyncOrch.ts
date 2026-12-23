import { formatTabDayBlock } from '@/components/kit/UIKit'
import { appendTabLogRowsOrch, loadTabThingsOrch } from '@/components/kit/DataKit'
import { SyncNotCoveredError, defineTabSyncOrch, fetchTabWebJsonOrch } from '@/components/kit/ServiceKit'
import { cities, daysOf, forecastRows, forecastUrl, type City, type ForecastAnswer } from './weatherBlock'

// What this tab fetches by itself. This is all a tab says: what it keeps up to date, which site
// it asks, how often, and how to save one answer. When to ask, trying again, not asking a site
// twice at once, Stop, and the line at the foot of the sidebar all come with it.
//
// It has a file of its own because the app loads it without the tab's pages, to fetch while the
// tab is closed (`sync` in tab.tsx).
const weatherSync = defineTabSyncOrch<City>({
  tab: 'starter-weather',
  label: 'Weather',
  words: { things: ['city', 'cities'] },
  things: () => loadTabThingsOrch(cities),
  data: [
    {
      id: 'forecast',
      label: 'Forecast',
      about: 'Seven days ahead, from Open-Meteo',
      site: 'api.open-meteo.com',
      every: 'six-hours',
      // The site lets web pages read it, so this works outside the desktop app too.
      anywhere: true,
      async update(city) {
        // Not a failure, so it is not tried again and again: there is nothing to ask for.
        if (city.latitude === null || city.longitude === null) throw new SyncNotCoveredError('No place on the map')
        const rows = forecastRows(await fetchTabWebJsonOrch<ForecastAnswer>(forecastUrl(city)))
        await appendTabLogRowsOrch(daysOf(city.id), rows)
        // Shown beside the city in the sync sheet; say nothing and it reads "Saved".
        return `${rows.length} days, up to ${formatTabDayBlock(rows[rows.length - 1].day)}`
      },
    },
  ],
})
export default weatherSync
