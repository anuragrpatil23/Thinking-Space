import { ChevronRight } from 'lucide-react'

/** Where the open file is, folder by folder. `onPick` gives the folder pressed and every folder down to the file. */
export default function ExplorerPathBarBlock({ folder, onPick }: { folder: string; onPick: (path: string, way: string[]) => void }) {
  if (!folder) return null
  const segments = folder.split('/')
  const way = segments.map((_, index) => segments.slice(0, index + 1).join('/'))
  return (
    <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border/40 px-2 py-1 text-caption text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {segments.map((segment, index) => (
        <span key={way[index]} className="flex shrink-0 items-center gap-0.5">
          {index > 0 && <ChevronRight className="h-3 w-3 shrink-0 opacity-40" />}
          <button
            type="button"
            className="ltm-touch-reach shrink-0 truncate rounded-sm underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => onPick(way[index], way)}
          >
            {segment}
          </button>
        </span>
      ))}
    </div>
  )
}
