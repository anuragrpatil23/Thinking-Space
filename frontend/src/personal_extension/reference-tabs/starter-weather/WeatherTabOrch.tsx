import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { InitialMarkBlock, TabWorkspaceBlock, useTabPlaceBlock, type WorkspaceNavSectionBlock } from '@/components/kit/UIKit'
import { loadTabLogRowsOrch, useTabThingsBlock } from '@/components/kit/DataKit'
import { TabSyncLineBlock, useTabSyncBlock } from '@/components/kit/ServiceKit'
import AddCityDialogBlock from './AddCityDialogBlock'
import CityPageBlock from './CityPageBlock'
import TodayPageBlock from './TodayPageBlock'
import { cities, cityToday, daysOf, type WeatherDay } from './weatherBlock'
import weatherSync from './weatherSyncOrch'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: data the tab fetches by itself.
//
// The shape to copy when what the tab shows comes from somewhere else: prices, a
// feed, an account, a forecast. weatherSyncOrch.ts says what is fetched; this file
// only shows what is in the vault, so it opens at once and works offline.
//
//   sidebar   one view (Today), then every city, and at the foot the sync line
//   Today     every city in one table
//   a city    the week ahead, and the days that are past
// ─────────────────────────────────────────────────────────────────────────────

type Selection = { kind: 'today' } | { kind: 'city'; id: string }

export default function WeatherTabOrch() {
  const places = useTabThingsBlock(cities)
  const sync = useTabSyncBlock(weatherSync)
  const [selection, setSelection] = useTabPlaceBlock<Selection>('starter-weather', { kind: 'today' })
  const [adding, setAdding] = useState(false)

  // Today in every city, from each city's own file; read again when a forecast has come in.
  const [today, setToday] = useState<Record<string, WeatherDay | null>>({})
  const lastFetched = sync.datasets[0]?.everyone.lastAt ?? null
  const cityIds = places.things.map(city => city.id).join(',')
  useEffect(() => {
    let live = true
    void Promise.all(places.things.map(async (city) => {
      const rows = await loadTabLogRowsOrch(daysOf(city.id))
      return [city.id, rows.find(row => row.day === cityToday(city)) ?? null] as const
    })).then((pairs) => { if (live) setToday(Object.fromEntries(pairs)) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cityIds stands for places.things
  }, [cityIds, lastFetched])

  const selected = selection.kind === 'city' ? [...places.things, ...places.aside].find(city => city.id === selection.id) ?? null : null
  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Weather',
      items: [{ id: 'today', label: 'Today', icon: CalendarDays, active: selection.kind === 'today', onSelect: () => setSelection({ kind: 'today' }) }],
    },
    {
      id: 'cities',
      label: 'Cities',
      items: places.things.map(city => ({
        id: city.id,
        label: city.title,
        leading: <InitialMarkBlock name={city.title} />,
        phoneLeading: <InitialMarkBlock name={city.title} size={22} />,
        trailing: today[city.id]?.high != null ? `${Math.round(today[city.id]!.high!)}°` : undefined,
        active: selection.kind === 'city' && selection.id === city.id,
        onSelect: () => setSelection({ kind: 'city', id: city.id }),
      })),
    },
  ]

  return (
    <TabWorkspaceBlock tab="starter-weather" title="Weather" sections={sections} sidebarFooter={<TabSyncLineBlock sync={weatherSync} />}>
      {selected ? (
        <CityPageBlock key={selected.id} city={selected} onSetAside={aside => void places.setAside(selected.id, aside)} />
      ) : (
        <TodayPageBlock places={places} today={today} onOpenCity={id => setSelection({ kind: 'city', id })} onAdd={() => setAdding(true)} />
      )}
      {adding && (
        <AddCityDialogBlock
          onClose={() => setAdding(false)}
          onAdd={async (found) => {
            // The sync sees the new city by itself and fetches its forecast.
            const added = await places.add(found)
            if (!added) return
            setAdding(false)
            setSelection({ kind: 'city', id: added.id })
          }}
        />
      )}
    </TabWorkspaceBlock>
  )
}
