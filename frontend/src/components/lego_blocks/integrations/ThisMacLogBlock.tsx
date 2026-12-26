import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import ThisMacProblemsBlock from '@/components/lego_blocks/units/ThisMacProblemsBlock'
import { useThisMacBlock } from '@/components/lego_blocks/hooks/shared/useThisMacBlock'
import { cn } from '@/lib/utils'
import { formatTabDayTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import type { ThisMacRowBlock } from '@/services/lego_blocks/units/thisMacWordsBlock'

const DOT: Record<ThisMacRowBlock['tone'], string> = { good: 'bg-success-vivid', bad: 'bg-warning-vivid', off: 'bg-muted-foreground/40' }

/** The debug console's tab This Mac: how each thing that runs by itself is doing, and its log. Switched it is in Settings. */
export default function ThisMacLogBlock() {
  const { rows, why, checkedAt } = useThisMacBlock()
  /** Opened or closed by hand; until then those with a problem are open. */
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  if (why) return <p className="px-4 py-3 text-label text-muted-foreground">{why === 'not-a-mac' ? 'For Macs only.' : 'In the installed app only.'}</p>
  if (!rows || !checkedAt) return null
  // What is wrong stands first
  const sorted = [...rows.filter(({ problem }) => problem), ...rows.filter(({ problem }) => !problem)]
  return (
    <div>
      <ThisMacProblemsBlock rows={rows} now={checkedAt} className="border-b border-border/50 px-4 py-3" />
      {sorted.map((row) => {
        const isOpen = chosen[row.id] ?? Boolean(row.problem)
        return (
          <div key={row.id} className="border-b border-border/40">
            <button type="button" aria-expanded={isOpen} onClick={() => setChosen(was => ({ ...was, [row.id]: !isOpen }))} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-muted/30">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', DOT[row.tone])} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{row.name}</span>
              <span className={cn('shrink-0 text-label', row.tone === 'bad' ? 'text-warning' : 'text-muted-foreground')}>{row.short}</span>
              <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} aria-hidden />
            </button>
            {isOpen && (
              <div className="space-y-1 pb-3 pl-[34px] pr-4">
                {!row.log?.length && <p className="text-label text-muted-foreground">{row.log ? 'Nothing has happened yet.' : row.says}</p>}
                {row.log?.map((line, at) => (
                  <div key={`${line.at}${at}`} className="flex gap-3 font-mono text-caption leading-relaxed">
                    <span className="w-[136px] shrink-0 tabular-nums text-muted-foreground">{formatTabDayTimeBlock(line.at, checkedAt)}</span>
                    <span className={cn('min-w-0 break-words', line.isBad ? 'text-destructive' : 'text-foreground')}>{line.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
