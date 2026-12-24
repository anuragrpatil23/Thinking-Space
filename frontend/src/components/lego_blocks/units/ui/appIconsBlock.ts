// THE ICON STORE: one icon for each thing the app names, so a place, a kind of thing or a common
// action looks the same wherever it is drawn (the rail, ⌘K, Settings, a tab). Change an icon here
// and everywhere follows.
//
//   import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'   (the app)
//   import { APP_ICONS } from '@/kit/UIKit'                               (a personal tab)
//   <IconButtonBlock icon={APP_ICONS.delete} label="Delete" … />
//
// It is not a fence. Anyone may import any lucide icon, or draw their own, for a meaning that is not
// here. When a new meaning is likely to be shared (a second screen will name the same thing), add it
// here in one line, and its note in appIconNotesBlock.ts. tests/appIcons.test.ts fails when a place
// in the store is drawn on the rail, ⌘K or Settings with another icon, or when two meanings share
// one icon without a note saying why.
//
// Only re-exports, read as a namespace: the bundler sends each `APP_ICONS.x` straight to its icon, so
// a screen loads only the icons it draws and the store adds nothing to startup
// (docs/contracts/STARTUP-PERFORMANCE.md). An object here would carry every icon into the first file.
import type { ComponentType } from 'react'

/** What the store holds: anything drawn from a `className`, as lucide icons are. */
export type AppIconBlock = ComponentType<{ className?: string }>

// ── Places ──
export { House as home } from 'lucide-react'
export { Compass as explorer } from 'lucide-react'
export { NewNoteNavIcon as newNote } from '@/components/lego_blocks/units/appShellNavIconsBlock'
export { OrganizerNavIcon as organizer } from '@/components/lego_blocks/units/appShellNavIconsBlock'
export { LibraryBig as reading } from 'lucide-react'
export { Waypoints as graph } from 'lucide-react'
export { Settings as settings } from 'lucide-react'
export { Search as search } from 'lucide-react'
export { FolderTree as projects } from 'lucide-react'
export { Rss as feed } from 'lucide-react'
export { Activity as activity } from 'lucide-react'

// ── Kinds of thing ──
export { FileText as note } from 'lucide-react'
export { Link2 as link } from 'lucide-react'
export { File as file } from 'lucide-react'
export { Folder as folder } from 'lucide-react'
export { FolderOpen as folderOpen } from 'lucide-react'
export { Image as picture } from 'lucide-react'
export { FileType as pdf } from 'lucide-react'
export { BookOpen as book } from 'lucide-react'
export { default as drawing } from '@/components/lego_blocks/units/ExcalidrawIconBlock'
export { Highlighter as highlight } from 'lucide-react'
export { ListChecks as task } from 'lucide-react'
export { SquareTerminal as session } from 'lucide-react'
export { Sparkles as ai } from 'lucide-react'

// ── Actions ──
export { Plus as add } from 'lucide-react'
export { X as close } from 'lucide-react'
export { Trash2 as delete } from 'lucide-react'
export { Copy as copy } from 'lucide-react'
export { Pencil as edit } from 'lucide-react'
export { Share2 as share } from 'lucide-react'
export { MoreHorizontal as more } from 'lucide-react'
export { Maximize2 as expand } from 'lucide-react'
export { ArrowUpRight as openHere } from 'lucide-react'
export { ExternalLink as openOutside } from 'lucide-react'
export { RefreshCw as refresh } from 'lucide-react'
export { ChevronLeft as back } from 'lucide-react'
export { SlidersHorizontal as options } from 'lucide-react'

// ── States ──
export { Loader2 as loading } from 'lucide-react'
export { CircleCheck as done } from 'lucide-react'
export { TriangleAlert as warning } from 'lucide-react'
export { CircleX as error } from 'lucide-react'
