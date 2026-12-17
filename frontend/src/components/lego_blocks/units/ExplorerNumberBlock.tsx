import { ExplorerFolderShapeBlock } from '@/components/lego_blocks/units/ExplorerFolderIconBlock'
import { cn } from '@/lib/utils'

/** A row's number, where its icon would be, in the icon's colour. A folder
 *  stays a folder with the number inside it; a file gets a small pale disc with
 *  a darker digit, so that in a list the names stand out before the numbers. Tried
 *  and turned down: discs for folders too (a list of them no longer looked
 *  like folders), a column of numbers before the arrow, a tinted number. */
export default function ExplorerNumberBlock({ value, kind, selected = false }: {
  value: number
  kind: 'folder' | 'folder-open' | 'file'
  /** The open file: the disc is the accent itself, the row's one strong point. */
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
      )}
    >
      {isFile ? (
        <span aria-hidden="true" className={cn('absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full', selected ? 'bg-selected-accent-solid' : 'bg-foreground/10')} />
      ) : (
        /* Solid whatever the icon style: the number needs a ground. */
        <ExplorerFolderShapeBlock open={kind === 'folder-open'} className="absolute left-1/2 top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2" />
      )}
      <span
        className={cn(
          'relative font-bold leading-none tracking-[-0.02em] tabular-nums',
          /* Centred on the folder's front panel, which sits lower when open. */
          isFile ? 'text-mini' : kind === 'folder-open' ? 'top-[2.5px] text-mini' : 'top-px text-mini',
          /* 4.5:1 on its disc in every theme (tests/themeContrast.test.ts). */
          !isFile ? 'text-white dark:text-background' : selected ? 'text-selected-accent-digit' : 'text-foreground/80',
        )}
      >
        {value}
      </span>
    </span>
  )
}
