import { cn } from '@/lib/utils'

/** A row's number: a small disc where the icon would be, in the icon's colour,
 *  so a coloured folder keeps its colour. An arrow still marks a folder. The
 *  disc is icon-sized and the number small inside it; larger, it crowded the
 *  name. Tried and turned down: the number cut into the folder or file icon,
 *  a column of numbers before the arrow, a tinted number. */
export default function ExplorerNumberBlock({ value, kind, selected = false }: {
  value: number
  kind: 'folder' | 'file'
  /** On the open file's own fill. */
  selected?: boolean
}) {
  return (
    <span
      className={cn(
        /* The icon's slot. A folder row's gap is 4px tighter than a file's; the
           margin evens it, so the names of one numbered list line up. */
        'ltm-explorer-number relative inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center',
        'text-[rgb(97,96,96)] dark:text-[rgb(150,150,154)]',
        kind === 'folder' && 'ltm-explorer-folder-icon mr-1',
        selected && 'text-white dark:text-white',
      )}
    >
      <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" />
      <span
        className={cn(
          'relative text-[7.5px] font-bold leading-none tracking-[-0.02em] tabular-nums',
          selected ? 'text-[var(--ltm-explorer-selected-color,#0063e1)]' : 'text-white dark:text-[#171717]',
        )}
      >
        {value}
      </span>
    </span>
  )
}
