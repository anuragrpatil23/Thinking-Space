import { ExplorerFolderShapeBlock } from '@/components/lego_blocks/units/ExplorerFolderIconBlock'
import { cn } from '@/lib/utils'

/** A row's number, where its icon would be, in the icon's colour. A folder
 *  stays a folder with the number inside it; a file gets a small disc. Tried
 *  and turned down: discs for folders too (a list of them no longer looked
 *  like folders), a column of numbers before the arrow, a tinted number. */
export default function ExplorerNumberBlock({ value, kind, along = 0, selected = false }: {
  value: number
  kind: 'folder' | 'folder-open' | 'file'
  /** Where a folder's tab sits (ExplorerFolderShapeBlock). */
  along?: number
  /** On the open file's own fill. */
  selected?: boolean
}) {
  const isFile = kind === 'file'
  return (
    <span
      className={cn(
        /* The icon's slot. A folder row's gap is 4px tighter than a file's; the
           margin evens it, so the names of one numbered list line up. */
        'ltm-explorer-number relative inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center',
        'text-[rgb(97,96,96)] dark:text-[rgb(150,150,154)]',
        !isFile && 'ltm-explorer-folder-icon mr-1',
        selected && 'text-white dark:text-white',
      )}
    >
      {isFile ? (
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" />
      ) : (
        /* Solid whatever the icon style: the number needs a ground. */
        <ExplorerFolderShapeBlock open={kind === 'folder-open'} along={along} className="absolute left-1/2 top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2" />
      )}
      <span
        className={cn(
          'relative font-bold leading-none tracking-[-0.02em] tabular-nums',
          /* Centred on the folder's front panel, which sits lower when open. */
          isFile ? 'text-[7.5px]' : kind === 'folder-open' ? 'top-[2.5px] text-[7px]' : 'top-px text-[7px]',
          selected ? 'text-[var(--ltm-explorer-selected-color,#0063e1)]' : 'text-white dark:text-[#171717]',
        )}
      >
        {value}
      </span>
    </span>
  )
}
