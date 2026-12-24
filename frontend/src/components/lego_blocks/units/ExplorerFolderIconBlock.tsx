import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/* Our own folder: a front panel with a darker tab behind it. Open, the front
   drops, and the dark back and a sheet of paper show, so the icon says open or
   shut where a folder on the way to what is open has no arrow. The tab stays
   put: moving it along by depth was tried three ways and taken out. All shades
   come from `currentColor`, so a folder's own colour carries. */
const TAB = 'M1 10V5.2C1 3.6 2 2.6 3.6 2.6h4c.9 0 1.5.3 2 1L11.6 6.4V10Z'
const BACK = 'M1 8.4C1 6.9 1.9 6 3.4 6h17.2C22.1 6 23 6.9 23 8.4V16H1Z'
const FRONT_SHUT = 'M1 8.6C1 6.9 2 6 3.7 6h16.6C22 6 23 6.9 23 8.6v9.2c0 2-1.2 3.2-3.2 3.2H4.2C2.2 21 1 19.8 1 17.8Z'
const FRONT_OPEN = 'M1 13C1 11.3 2 10.4 3.7 10.4h16.6c1.7 0 2.7.9 2.7 2.6v4.8c0 2-1.2 3.2-3.2 3.2H4.2C2.2 21 1 19.8 1 17.8Z'
/* Darker than the front; lighter in dark mode, where darker is the background. */
const SHADE = { fill: 'color-mix(in srgb, currentColor 74%, var(--ltm-folder-shade, black))' }

export function ExplorerFolderShapeBlock({ open, className }: { open: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className}>
      <path d={TAB} style={SHADE} />
      {open && <path d={BACK} style={SHADE} />}
      {open && <rect x="2.6" y="7.4" width="18.8" height="8" rx="1.3" fill="white" />}
      <path d={open ? FRONT_OPEN : FRONT_SHUT} fill="currentColor" />
    </svg>
  )
}

/** A folder row's icon. The "Outline" icon style keeps its line icons; which
 *  of the two shows is up to styles/explorer.css, since the style is set on the shell. */
export default function ExplorerFolderIconBlock({ open, className }: { open: boolean; className?: string }) {
  const Outline = open ? APP_ICONS.folderOpen : APP_ICONS.folder
  const shared = cn('ltm-explorer-folder-icon h-3.5 w-3.5 shrink-0', className)
  return (
    <>
      <ExplorerFolderShapeBlock open={open} className={cn(shared, 'ltm-explorer-folder-solid')} />
      <Outline aria-hidden="true" className={cn(shared, 'ltm-explorer-glyph ltm-explorer-folder-outline')} />
    </>
  )
}
