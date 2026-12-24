import { useState } from 'react'
import { FileText } from 'lucide-react'
import { useLatestNotesBlock } from '@/components/lego_blocks/hooks/shared/useLatestNotesBlock'
import LatelyListBlock from '@/components/lego_blocks/units/LatelyListBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** As many rows as stand under each other without scrolling, on an iPad upright or turned. */
const latelyCount = () => Math.max(4, Math.min(12, Math.floor((window.innerHeight - 220) / 74)))

function WhatToDo() {
  return <EmptyStateBlock fill icon={FileText} title="Open a file to start" description="Pick one from the list, or press + above the list to write a new note." />
}

function LatelyStage({ onOpenFile }: { onOpenFile: (path: string) => void }) {
  const [count] = useState(latelyCount)
  const lately = useLatestNotesBlock(count, true)
  // Being read: nothing, and not a word that goes away again
  if (!lately) return null
  if (lately.length === 0) return <WhatToDo />
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-[44rem] px-4 pb-[calc(var(--ltm-safe-bottom,0px)+2rem)] pt-6">
        <LatelyListBlock notes={lately} onOpenFile={onOpenFile} />
      </div>
    </div>
  )
}

/** Beside the list of files while none is open: on the iPad the last notes, one touch away; on the Mac a word on what to do. */
export default function EmptyFilesStageBlock({ onIos, onOpenFile }: { onIos: boolean; onOpenFile: (path: string) => void }) {
  return onIos ? <LatelyStage onOpenFile={onOpenFile} /> : <WhatToDo />
}
