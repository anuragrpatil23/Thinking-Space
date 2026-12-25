import { useMemo } from 'react'
import { ArchiveRestore } from 'lucide-react'
import {
  CHART_HUES_BLOCK, chartLineBlock, DataStateBlock, EmptyStateBlock, ScienceChartBlock, SummaryPanelBlock, TabPageBlock, TabSectionBlock,
  formatTabDayFromNowBlock,
} from '@/kit/UIKit'
import { useTabLogBlock } from '@/kit/DataKit'
import { cityToday, daysOf, type City } from './weatherBlock'

// One city: the week ahead beside what the last days turned out to be. The log
// hook reads the file again whenever the sync writes to it.
export default function CityPageBlock({ city, onSetAside }: { city: City; onSetAside: (aside: boolean) => void }) {
  const log = useTabLogBlock(useMemo(() => daysOf(city.id), [city.id]))
  const today = cityToday(city)
  const days = log.rows.filter((row): row is typeof row & { day: string } => row.day !== null).sort((a, b) => a.day.localeCompare(b.day))
  const ahead = days.filter(row => row.day >= today)
  const now = ahead.find(row => row.day === today)
  const wet = ahead.find(row => (row.rain ?? 0) >= 50)

  const shown = days.slice(-21)
  return (
    <TabPageBlock
      title={city.title}
      description={city.region || undefined}
      actions={[city.setAside
        ? { key: 'back', label: 'Bring it back', icon: ArchiveRestore, onClick: () => onSetAside(false) }
        : { key: 'aside', label: 'Set aside', destructive: true, onClick: () => onSetAside(true) }]}
      aside={ahead.length > 0 ? (
        <SummaryPanelBlock
          label="Today"
          value={now?.high != null ? `${Math.round(now.high)}°` : 'Not known'}
          note={now?.sky || undefined}
          rows={[
            { label: 'Low', value: now?.low != null ? `${Math.round(now.low)}°` : null },
            { label: 'Next likely rain', value: wet ? formatTabDayFromNowBlock(wet.day) : 'None this week', sub: wet ? `${wet.rain}% chance` : undefined, divided: true },
          ]}
        />
      ) : undefined}
    >
      <DataStateBlock
        status={log.status}
        error={log.error}
        onRetry={log.reload}
        unreadable={log.unreadable}
        isEmpty={days.length === 0}
        empty={<EmptyStateBlock title="No forecast yet" description="It comes in by itself. The line at the foot of the sidebar says how that is going." />}
      >
        <TabSectionBlock title="High and low">
          <ScienceChartBlock
            kind="time"
            tall={260}
            y={{ name: 'Temperature', format: value => `${Math.round(value)}°` }}
            lines={[
              { key: 'high', name: 'High', points: shown.map(row => ({ at: Date.parse(row.day), value: row.high })), color: chartLineBlock(CHART_HUES_BLOCK.orange) },
              { key: 'low', name: 'Low', points: shown.map(row => ({ at: Date.parse(row.day), value: row.low })), color: chartLineBlock(CHART_HUES_BLOCK.sky) },
            ]}
            // The lines' names stand at their ends
            edge={shown.slice(-1).flatMap(row => [['High', row.high] as const, ['Low', row.low] as const]).flatMap(([label, value]) => (value === null ? [] : [{ key: label, value, label }]))}
          />
        </TabSectionBlock>
      </DataStateBlock>
    </TabPageBlock>
  )
}
