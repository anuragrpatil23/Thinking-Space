import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ConnectionMarkBlock, type ConnectionMarkIdBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'

// One connection in Settings ▸ Accounts, as System Settings lists accounts: the
// service, one quiet line of who, what and when, its status in one column that lines
// up down the list, and an arrow. Everything you can do to it is in its sheet.

export type ConnectionStatusBlock = 'connected' | 'not-set' | 'not-answering' | 'refused' | 'saved'

const STATUS_WORD: Record<ConnectionStatusBlock, string> = {
  connected: 'Connected',
  'not-set': 'Not set',
  'not-answering': 'Not answering',
  refused: 'Key refused',
  saved: 'Saved',
}

/** The dot and the word. Only the dot has colour. */
export function ConnectionStatusBlock({ status }: { status: ConnectionStatusBlock }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-label text-muted-foreground">
      <span className={cn(
        'h-[7px] w-[7px] shrink-0 rounded-full',
        status === 'connected' && 'bg-success-vivid',
        status === 'not-answering' && 'bg-warning-vivid',
        status === 'refused' && 'bg-destructive-vivid',
        (status === 'not-set' || status === 'saved') && 'bg-muted-foreground/40',
      )} />
      {STATUS_WORD[status]}
    </span>
  )
}

export function ConnectionRowBlock({
  mark,
  name,
  line,
  status,
  addLabel,
  onOpen,
}: {
  mark: ConnectionMarkIdBlock
  name: string
  /** Who, what and when: "Key ending …7Qa2 · tested today 09:12". */
  line: ReactNode
  status: ConnectionStatusBlock
  /** For a connection not set yet: the one accent-coloured invitation ("Add key"). */
  addLabel?: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-settings-label={name}
      className="grid w-full grid-cols-[30px_minmax(0,1fr)_auto_14px] items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/50 active:bg-muted max-sm:min-h-[56px] sm:grid-cols-[30px_minmax(0,1fr)_128px_14px]"
    >
      <ConnectionMarkBlock id={mark} />
      <span className="min-w-0">
        <span className="block truncate text-body font-medium leading-tight text-foreground max-sm:font-normal">{name}</span>
        <span className="block text-label leading-snug text-muted-foreground max-sm:line-clamp-2 sm:truncate">{line}</span>
      </span>
      {status === 'not-set' && addLabel
        ? <span className="text-label font-semibold text-link">{addLabel}</span>
        : <ConnectionStatusBlock status={status} />}
      <ChevronRight className="h-4 w-4 text-muted-foreground/60" aria-hidden />
    </button>
  )
}
