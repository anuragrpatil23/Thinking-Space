import { BannerBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { useSaidByBannerBlock } from '@/services/lego_blocks/units/appBannerBlock'

// How an open file waits, and how it says that something went wrong: the same in every viewer.
// They are the shared states of StateBlock, set on the page a file is shown on.

/** The file, or the code that shows its kind, is still on its way. */
export function DocumentOpeningBlock({ label = 'Opening the file', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex bg-paper', className)}>
      <LoadingStateBlock shape="pane" label={label} />
    </div>
  )
}

/** Our own sentences say what happened first and what to do after it; a system's message is only the reason. */
function failureWords(what: string, message: string): { title: string; description?: string } {
  const own = /^(This [^.]+)\.(?:\s+(.+))?$/s.exec(message.trim())
  if (own) return { title: own[1], description: own[2] }
  return { title: `${what} could not be opened`, description: message.trim() || undefined }
}

/** The file cannot be shown at all: in the middle of the page it would have filled. */
export function DocumentFailedBlock({ what = 'This file', message }: {
  /** "This PDF", "This picture". */
  what?: string
  message: string
}) {
  const { title, description } = failureWords(what, message)
  return <ErrorStateBlock fill title={title} description={description} />
}

/** The file is there, but what was asked of it did not work. With `onLoadLatest` the file was changed
    elsewhere meanwhile, and the person can take that version. */
export function DocumentProblemBlock({ message, onLoadLatest, className }: {
  message: string | null
  onLoadLatest?: () => void
  /** Where it stands, not how it looks. */
  className?: string
}) {
  const isSaid = useSaidByBannerBlock(message)
  if ((!message || isSaid) && !onLoadLatest) return null
  return (
    <div className={className}>
      <BannerBlock
        tone="bad"
        title={message ?? 'This file changed on disk while you were editing.'}
        action={onLoadLatest && { label: 'Load latest file version', onClick: onLoadLatest }}
      />
    </div>
  )
}
