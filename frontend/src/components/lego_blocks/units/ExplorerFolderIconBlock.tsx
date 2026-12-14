import { Folder, FolderOpen } from 'lucide-react'
import { cn } from '@/lib/utils'

/* Our own folder: a front panel with a darker tab behind it. Open, the front
   drops, and the dark back and a sheet of paper show, so the icon says open or
   shut where a folder on the way to what is open has no arrow. The tab says
   how deep: at the left for a top folder, at the right for the lowest level
   showing under it, and evenly between. (A fixed step per level left most
   folders near the middle; starting over after three made a deep folder look
   like a top one.) All shades come from `currentColor`, so a folder's own
   colour carries. */

/* Upright on the left and sloped on the right wherever it sits: sloped on both
   sides, a tab near the middle read as a briefcase handle. */
const TAB = 'M1 10V5.2c0-1.6 1-2.6 2.6-2.6h1.9c.9 0 1.5.3 2 1l2.5 2.8V10Z'
const TAB_TRAVEL = 11.6
const BACK = 'M1 8.4C1 6.9 1.9 6 3.4 6h17.2C22.1 6 23 6.9 23 8.4V16H1Z'
const FRONT_SHUT = 'M1 8.6C1 6.9 2 6 3.7 6h16.6C22 6 23 6.9 23 8.6v9.2c0 2-1.2 3.2-3.2 3.2H4.2C2.2 21 1 19.8 1 17.8Z'
const FRONT_OPEN = 'M1 13C1 11.3 2 10.4 3.7 10.4h16.6c1.7 0 2.7.9 2.7 2.6v4.8c0 2-1.2 3.2-3.2 3.2H4.2C2.2 21 1 19.8 1 17.8Z'
/* Darker than the front; lighter in dark mode, where darker is the background. */
const SHADE = { fill: 'color-mix(in srgb, currentColor 74%, var(--ltm-folder-shade, black))' }

export function ExplorerFolderShapeBlock({ open, along, className }: {
  open: boolean
  /** 0 at the top folder, 1 at the lowest level showing under it. */
  along: number
  className?: string
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className}>
      <path
        d={TAB}
        className="transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ ...SHADE, transform: `translateX(${(along * TAB_TRAVEL).toFixed(2)}px)` }}
      />
      {open && <path d={BACK} style={SHADE} />}
      {open && <rect x="2.6" y="7.4" width="18.8" height="8" rx="1.3" fill="white" />}
      <path d={open ? FRONT_OPEN : FRONT_SHUT} fill="currentColor" />
    </svg>
  )
}

/** A folder row's icon. The "Outline" icon style keeps its line icons; which
 *  of the two shows is up to index.css, since the style is set on the shell. */
export default function ExplorerFolderIconBlock({ open, along, className }: {
  open: boolean
  /** 0 at the top folder, 1 at the lowest level showing under it. */
  along: number
  className?: string
}) {
  const Outline = open ? FolderOpen : Folder
  const shared = cn('ltm-explorer-folder-icon h-3.5 w-3.5 shrink-0', className)
  return (
    <>
      <ExplorerFolderShapeBlock open={open} along={along} className={cn(shared, 'ltm-explorer-folder-solid')} />
      <Outline aria-hidden="true" className={cn(shared, 'ltm-explorer-glyph ltm-explorer-folder-outline')} />
    </>
  )
}
