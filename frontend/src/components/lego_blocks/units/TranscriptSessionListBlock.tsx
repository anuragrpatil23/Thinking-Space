import TranscriptStatusPillBlock from '@/components/lego_blocks/units/TranscriptStatusPillBlock'
import { formatSessionWhenBlock } from '@/components/lego_blocks/units/transcriptSessionStatusBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { DataTableBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { ChainSessionTranscriptBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

const COLUMNS: DataTableColumnBlock<ChainSessionTranscriptBlock>[] = [
  { key: 'index', header: '#', width: '36px', value: part => part.index, cell: part => part.index },
  { key: 'when', header: 'When', width: '168px', value: part => part.session.startedIso ?? '', cell: part => <span className="whitespace-nowrap">{formatSessionWhenBlock(part.session)}</span> },
  { key: 'messages', header: 'Messages', width: '84px', align: 'right', value: part => part.session.userMsgCount, cell: part => part.session.userMsgCount },
  { key: 'topic', header: 'Topic', value: part => part.session.topic || '', cell: part => <span className="block truncate" title={part.session.topic || undefined}>{part.session.topic || '(no topic)'}</span> },
  { key: 'model', header: 'Model', width: '120px', align: 'right', value: part => part.session.model ?? '', cell: part => (part.status === 'ok' ? <span className="text-muted-foreground">{part.session.model ?? ''}</span> : <TranscriptStatusPillBlock status={part.status} />) },
]

/** Which session of a chain to read.
 *  A table rather than a row of chips: a chip can only hold a clock time, so
 *  choosing which session to read meant opening them until you found the one
 *  you meant. The columns are the ones you actually pick on — how long it ran,
 *  how much was said, which model, and whether there is anything to read at
 *  all. Pressing the picked row again goes back to all of them. */
export default function TranscriptSessionListBlock({ parts, selected, onSelect }: {
  parts: ChainSessionTranscriptBlock[]
  selected: 'all' | number
  onSelect: (selected: 'all' | number) => void
}) {
  return (
    <div className="shrink-0 border-b border-border/40 px-3">
      <div className="flex justify-end pt-1.5"><ChipBlock size="sm" on={selected === 'all'} count={parts.length} onClick={() => onSelect('all')} title="Read every session in this chain, in order">All</ChipBlock></div>
      <DataTableBlock bare dense tools={false} layoutId={false} maxHeight={208} rows={parts} rowKey={part => part.session.path} columns={COLUMNS} onRowClick={part => onSelect(selected === part.index ? 'all' : part.index)} rowClassName={part => selected === part.index && 'bg-foreground/[0.06]'} />
    </div>
  )
}
