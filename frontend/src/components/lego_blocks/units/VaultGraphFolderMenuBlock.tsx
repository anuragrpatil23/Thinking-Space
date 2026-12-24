import { useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DataTableFilterPartBlock } from '@/components/lego_blocks/units/ui/DataTableFilterPartBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { graphFolderLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { cn } from '@/lib/utils'

/**
 * Which top folders the graph shows. One button, however many folders there are: the graph
 * itself says their names and colours. Nothing ticked is all of them.
 */
export function VaultGraphFolderMenuBlock({ folders, counts, colors, ticked, onTick }: {
  folders: readonly string[]
  counts: ReadonlyMap<string, number>
  colors: ReadonlyMap<string, string>
  ticked: ReadonlySet<string>
  onTick: (next: ReadonlySet<string>) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const asSheet = window.innerWidth < 768
  const only = ticked.size === 1 ? graphFolderLabelBlock([...ticked][0]) : `${ticked.size} folders`
  return (
    <>
      <Button ref={button} type="button" variant="outline" size="sm" on={ticked.size > 0} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(now => !now)} title="Choose which folders the graph shows">
        <span className="max-w-40 truncate">{ticked.size === 0 ? 'Folders' : only}</span>
        <ChevronDown />
      </Button>
      {open && (
        <PopoverBlock anchor={button} onClose={() => setOpen(false)} label="Folders the graph shows" align="end" width={248} maxHeight={() => Math.min(440, window.innerHeight * 0.7)} scroll={false} asSheet={asSheet} className={cn('p-1.5', asSheet ? 'rounded-t-panel' : 'rounded-control')}>
          <DataTableFilterPartBlock
            choices={folders.map(value => ({ value, count: counts.get(value) ?? 0 }))}
            ticked={ticked.size === 0 ? null : [...ticked]}
            label={graphFolderLabelBlock}
            color={value => colors.get(value)}
            onTick={next => onTick(new Set(next ?? []))}
            clearLabel="Show all folders"
            asSheet={asSheet}
            onDone={() => setOpen(false)}
          />
        </PopoverBlock>
      )}
    </>
  )
}
