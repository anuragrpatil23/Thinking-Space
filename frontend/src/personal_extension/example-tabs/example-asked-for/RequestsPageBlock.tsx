import { MessageSquarePlus } from 'lucide-react'
import { DataTableBlock, TabPageBlock, TableCellBlock, formatTabCountBlock, toTabDayBlock, type DataTableColumnBlock } from '@/components/kit/UIKit'
import type { Asking } from './askingBlock'
import { STATES, type Request } from './askedBlock'
import { askersOf, asksFor, underneathOf } from './tellingBlock'
import { MonthDotsBlock, StateChipBlock } from './voicePartsBlock'

export default function RequestsPageBlock({ asking, onOpen, onAdd }: { asking: Asking; onOpen: (request: Request) => void; onAdd: () => void }) {
  const today = toTabDayBlock()
  const { requests, voices, shipped, heard } = asking
  const askers = (request: Request) => askersOf(request.id, voices).length
  const detail = (request: Request) => {
    const left = shipped.find(entry => entry.request.id === request.id)?.waiting.length
    return left ? `${left} still to tell` : underneathOf(request, voices)
  }
  const columns: Array<DataTableColumnBlock<Request>> = [
    { key: 'title', header: 'Request', width: '40%', cell: request => <TableCellBlock primary={<span className="font-medium">{request.title}</span>} secondary={detail(request)} />, sortValue: request => request.title },
    { key: 'months', header: 'Last 12 months', cell: request => <MonthDotsBlock asks={asksFor(request.id, voices)} today={today} />, sortValue: request => asksFor(request.id, voices)[0]?.day ?? '', sortFirst: 'desc', headerTitle: 'Sorts by who asked last', hideOnPhone: true },
    { key: 'people', header: 'People', align: 'right', cell: askers, sortValue: askers, sortFirst: 'desc' },
    { key: 'state', header: 'Where it stands', cell: request => <StateChipBlock state={request.state} />, sortValue: request => STATES.indexOf(request.state) },
  ]
  return (
    <TabPageBlock
      title="Requests"
      description="What people asked for, counted by person, in their own words."
      meta={formatTabCountBlock(heard.length, 'ask')}
      actions={[
        { key: 'heard', label: 'Add what you heard', icon: MessageSquarePlus, primary: true, onClick: onAdd },
      ]}
    >
      <DataTableBlock rows={requests} columns={columns} rowKey={request => request.id} onRowClick={onOpen} initialSort={{ key: 'people', direction: 'desc' }} />
    </TabPageBlock>
  )
}
