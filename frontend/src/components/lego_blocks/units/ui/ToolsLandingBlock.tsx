import { LayoutGrid } from 'lucide-react'

// Landing for the Tools section. The tab is an empty slot for now, so this
// is all it shows.
export default function ToolsLandingBlock() {
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border/60 text-muted-foreground">
        <LayoutGrid className="h-6 w-6" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">No tools yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          This space is being kept for what comes next.
        </p>
      </div>
    </div>
  )
}
