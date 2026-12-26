import { FileText } from 'lucide-react'
import { useBeforeFirstNoteBlock } from '@/components/lego_blocks/hooks/shared/useBeforeFirstNoteBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'

/** Beside the list of files while none is open: a word on what to do, the same on the Mac and the iPad. */
export default function EmptyFilesStageBlock({ onShowList }: {
  /** Given while the list is out of sight (a narrow window, or folded away): brings it. */
  onShowList?: () => void
}) {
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
