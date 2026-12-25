import { useCallback, useState } from 'react'
import { FileText } from 'lucide-react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import { useBeforeFirstNoteBlock } from '@/components/lego_blocks/hooks/shared/useBeforeFirstNoteBlock'
import LatelyListBlock from '@/components/lego_blocks/units/LatelyListBlock'
import { EmptyStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { useAppReportsBlock } from '@/services/lego_blocks/units/appReportsBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { readLatestNotesOrch, type LatestNoteBlock } from '@/services/orchestrators/latestNotesOrch'

const NONE: LatestNoteBlock[] = []

/** As many rows as stand under each other without scrolling, on an iPad upright or turned. */
const latelyCount = () => Math.max(4, Math.min(12, Math.floor((window.innerHeight - 220) / 74)))

function WhatToDo({ onShowList }: { onShowList?: () => void }) {
  const isBeforeFirstNote = useBeforeFirstNoteBlock()
  if (isBeforeFirstNote) {
    return (
      <EmptyStateBlock
        fill icon={FileText} title="No notes yet" description="What you write is kept here, as files in your folder."
        action={{ label: 'Write your first note', onClick: () => requestAppBlock('new-note') }}
      />
    )
  }
  if (onShowList) return <EmptyStateBlock fill icon={FileText} title="Open a file to start" description="Your files are in a list at the side." action={{ label: 'Show files', onClick: onShowList }} />
  return <EmptyStateBlock fill icon={FileText} title="Open a file to start" description="Pick one from the list, or press + above the list to write a new note." />
}

function LatelyStage({ onOpenFile }: { onOpenFile: (path: string) => void }) {
  const [count] = useState(latelyCount)
  const { indexWasRead } = useAppReportsBlock()
  // "None" counts only from a reading made after the index was read through: until then there is no answer.
  const lately = useIndexReadingBlock<LatestNoteBlock[] | null>(useCallback(async () => {
    const notes = await readLatestNotesOrch(count, true)
    return notes.length > 0 || indexWasRead ? notes : null
  }, [count, indexWasRead]), NONE)
  if (!lately) return indexWasRead ? null : <LoadingStateBlock shape="pane" label="Reading your notes" />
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
export default function EmptyFilesStageBlock({ onIos, onOpenFile, onShowList }: {
  onIos: boolean
  onOpenFile: (path: string) => void
  /** Given while the list is out of sight (a narrow window, or folded away): brings it. */
  onShowList?: () => void
}) {
  return onIos ? <LatelyStage onOpenFile={onOpenFile} /> : <WhatToDo onShowList={onShowList} />
}
