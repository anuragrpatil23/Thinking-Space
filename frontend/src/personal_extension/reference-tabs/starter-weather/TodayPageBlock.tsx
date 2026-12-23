import { CloudSun, Plus } from 'lucide-react'
import { DataStateBlock, DataTableBlock, EmptyStateBlock, InitialMarkBlock, TabPageBlock, TableCellBlock, formatTabCountBlock } from '@/components/kit/UIKit'
import type { UseTabThingsBlock } from '@/components/kit/DataKit'
import type { WeatherDay, cities } from './weatherBlock'

// Every city's weather today, in one table. A city still waiting for its first
// forecast says so; a missing number is never shown as 0.

const degrees = (value: number | null | undefined) => (value === null || value === undefined ? '–' : `${Math.round(value)}°`)

export default function TodayPageBlock({ places, today, onOpenCity, onAdd }: {
  places: UseTabThingsBlock<typeof cities.fields>
  /** Today's forecast, by city id. */
  today: Record<string, WeatherDay | null>
  onOpenCity: (id: string) => void
  onAdd: () => void
}) {
  const add = { key: 'add', label: 'Add city', icon: Plus, onClick: onAdd }
  return (
    <TabPageBlock
      title="Today"
      description="The weather today, in each of your cities."
      meta={places.things.length > 0 ? formatTabCountBlock(places.things.length, 'city', 'cities') : undefined}
      actions={[{ ...add, primary: places.things.length === 0 }]}
    >
      <DataStateBlock
        status={places.status}
        error={places.error}
        onRetry={places.reload}
        unreadable={places.unreadable}
        isEmpty={places.things.length === 0}
        empty={<EmptyStateBlock icon={CloudSun} title="No cities yet" description="Add one and its forecast comes in by itself." action={add} />}
      >
        <DataTableBlock
          rows={places.things}
          rowKey={city => city.id}
          onRowClick={city => onOpenCity(city.id)}
          initialSort={{ key: 'title', direction: 'asc' }}
          columns={[
            {
              key: 'title',
              header: 'City',
              cell: city => (
                <span className="flex items-center gap-2.5">
                  <InitialMarkBlock name={city.title} size={22} />
                  <TableCellBlock primary={<span className="font-semibold">{city.title}</span>} secondary={city.region || undefined} />
                </span>
              ),
              sortValue: city => city.title,
            },
            { key: 'sky', header: 'Sky', cell: city => today[city.id]?.sky || 'No forecast yet', sortValue: city => today[city.id]?.sky ?? '' },
            { key: 'high', header: 'High', cell: city => degrees(today[city.id]?.high), sortValue: city => today[city.id]?.high ?? null },
            { key: 'low', header: 'Low', cell: city => degrees(today[city.id]?.low), sortValue: city => today[city.id]?.low ?? null, hideOnPhone: true },
            { key: 'rain', header: 'Chance of rain', cell: city => (today[city.id]?.rain == null ? '–' : `${today[city.id]!.rain}%`), sortValue: city => today[city.id]?.rain ?? null },
          ]}
          rowActions={city => [{ key: 'aside', label: 'Set aside', destructive: true, onClick: () => void places.setAside(city.id, true) }]}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
