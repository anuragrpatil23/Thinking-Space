import { LayoutGrid } from 'lucide-react'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// Landing for the Tools section. The tab is an empty slot for now, so this
// is all it shows.
export default function ToolsLandingBlock() {
  return <EmptyStateBlock fill icon={LayoutGrid} title="No tools yet" description="This space is being kept for what comes next." />
}
