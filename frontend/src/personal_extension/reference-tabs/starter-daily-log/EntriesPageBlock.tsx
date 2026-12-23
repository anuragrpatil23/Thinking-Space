import { Download, List } from 'lucide-react'
import {
  DataStateBlock,
  DataTableBlock,
  EmptyStateBlock,
  TabPageBlock,
  downloadTabTextFileOrch,
  formatTabCountBlock,
  formatTabDayBlock,
  formatTabNumberBlock,
  toTabCsvOrch,
  type UseTabLogBlock,
} from '@/components/kit'
import type { WeightEntry, weightLog } from './weightLogBlock'

// The Entries view: the same numbers as a table. Exact values, and the place
// to take a wrong one out (Remove offers Undo).

export default function EntriesPageBlock({
  log,
  entries,
}: {
  log: UseTabLogBlock<typeof weightLog.columns>
  entries: Array<WeightEntry & { day: string; kg: number }>
}) {
  return (
    <TabPageBlock
      title="Entries"
      description="Everything you entered, newest first."
      meta={entries.length > 0 ? formatTabCountBlock(entries.length, 'entry', 'entries') : undefined}
      actions={[{
        key: 'export',
        label: 'Download as CSV',
        icon: Download,
        disabled: entries.length === 0,
        onClick: () => downloadTabTextFileOrch('weight.csv', toTabCsvOrch(['day', 'kg', 'note'], entries.map(entry => [entry.day, entry.kg, entry.note])), 'text/csv'),
      }]}
    >
      <DataStateBlock
        status={log.status}
        error={log.error}
        onRetry={log.reload}
        unreadable={log.unreadable}
        isEmpty={entries.length === 0}
        empty={<EmptyStateBlock icon={List} title="No entries yet" description="Add one from the Overview." />}
      >
        <DataTableBlock
          rows={[...entries].reverse()}
          rowKey={entry => entry.id}
          dense
          columns={[
            { key: 'day', header: 'Day', cell: entry => formatTabDayBlock(entry.day), sortValue: entry => entry.day, width: '160px' },
            { key: 'kg', header: 'Weight', align: 'right', cell: entry => `${formatTabNumberBlock(entry.kg, 1, 1)} kg`, sortValue: entry => entry.kg, formatValue: kg => `${formatTabNumberBlock(kg, 1, 1)} kg`, width: '120px' },
            { key: 'note', header: 'Note', sortValue: false },
          ]}
          rowActions={entry => [{ key: 'remove', label: 'Remove', destructive: true, onClick: () => void log.remove(entry.id) }]}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
