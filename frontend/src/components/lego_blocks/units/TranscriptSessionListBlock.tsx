import TranscriptStatusPillBlock from '@/components/lego_blocks/units/TranscriptStatusPillBlock'
import { formatSessionWhenBlock } from '@/components/lego_blocks/units/transcriptSessionStatusBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'
import type { ChainSessionTranscriptBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

/** Which session of a chain to read.
 *  A table rather than a row of chips: a chip can only hold a clock time, so
 *  choosing which session to read meant opening them until you found the one
 *  you meant. The columns are the ones you actually pick on — how long it ran,
 *  how much was said, which model, and whether there is anything to read at
 *  all. */
export default function TranscriptSessionListBlock({ parts, selected, onSelect }: {
  parts: ChainSessionTranscriptBlock[]
  selected: 'all' | number
  onSelect: (selected: 'all' | number) => void
}) {
  return (
    <div className="max-h-52 shrink-0 overflow-auto border-b border-border/40 bg-muted/20">
      <table className="w-full text-caption">
        <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur-sm">
          <tr className="text-left text-muted-foreground">
            <th className="w-8 px-3 py-1.5 font-medium">#</th>
            <th className="w-32 px-2 py-1.5 font-medium">When</th>
            <th className="w-20 px-2 py-1.5 text-right font-medium">Messages</th>
            <th className="px-2 py-1.5 font-medium">Topic</th>
            <th className="w-28 px-3 py-1 text-right font-medium">
              <ChipBlock size="sm" on={selected === 'all'} count={parts.length} onClick={() => onSelect('all')} title="Read every session in this chain, in order">
                All
              </ChipBlock>
            </th>
          </tr>
        </thead>
        <tbody>
          {parts.map(part => {
            const isSelected = selected === part.index
            return (
              <tr
                key={part.session.path}
                // Clicking the selected row again goes back to all —
                // otherwise the only way out of one session is the header
                // button, which is nowhere near the row you just clicked.
                onClick={() => onSelect(isSelected ? 'all' : part.index)}
                aria-selected={isSelected}
                className={cn(
                  'border-t border-border/30 transition-colors',
                  isSelected ? SELECTED_ITEM_CLASS_BLOCK : 'hover:bg-foreground/[0.04]',
                )}
                title={part.session.topic || '(no topic)'}
              >
                <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{part.index}</td>
                <td className="whitespace-nowrap px-2 py-1.5 tabular-nums text-foreground/80">
                  {formatSessionWhenBlock(part.session)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-foreground/70">
                  {part.session.userMsgCount}
                </td>
                <td className="max-w-0 truncate px-2 py-1.5 text-foreground/70">
                  {part.session.topic || (
                    <span className="text-muted-foreground/60">(no topic)</span>
                  )}
                </td>
                <td className="px-3 py-1.5 text-right">
                  {part.status === 'ok' ? (
                    <span className="whitespace-nowrap text-micro text-muted-foreground/70">
                      {part.session.model ?? ''}
                    </span>
                  ) : (
                    <TranscriptStatusPillBlock status={part.status} />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
