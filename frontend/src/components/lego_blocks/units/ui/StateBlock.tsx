import type { ComponentType, ReactNode } from 'react'
import { Info, Inbox } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import type { TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import type { TabUnreadableFileBlock } from '@/services/orchestrators/tabDataOrch'
import ClawdMomentBlock from '@/components/lego_blocks/units/ClawdMomentBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

// What a page shows when it has nothing to show yet. Every list, table and
// board has three such moments (still loading, nothing there, something broke)
// and a tab that skips one looks broken at exactly the moment a new person
// first opens it. DataStateBlock handles all three in one line.

/** Nothing here yet: say what would be here, and offer the one way to add it. */
export function EmptyStateBlock({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  fill = false,
  done = false,
  picture,
}: {
  /** What would be here. At full size Clawd is thinking of it. */
  icon?: ComponentType<{ className?: string }>
  /** In place of the icon, where being done is worth a picture (a MoonStillBlock): the title grows with it. */
  picture?: ReactNode
  /** "No books yet", not "No data". */
  title: string
  /** One sentence on what to do, or what will appear here. */
  description?: ReactNode
  action?: { label: string; onClick: () => void; icon?: ComponentType<{ className?: string }> }
  /** Inside a panel or a column, where the full size would shout. */
  compact?: boolean
  /** The whole pane is empty: centred in all of it, with no dashed box around it. */
  fill?: boolean
  /** Empty because it is all dealt with, not because nothing has come yet. */
  done?: boolean
}) {
  const ActionIcon = action?.icon
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', fill ? 'h-full min-h-0 flex-1' : 'rounded-panel border border-dashed border-border/70', compact ? 'gap-2 py-6' : 'gap-3 py-14')}>
      {picture ?? (compact ? (
        <div className="flex h-9 w-9 items-center justify-center rounded-control border border-border/60 bg-card text-muted-foreground">
          <Icon className="h-4 w-4" />
        </div>
      ) : <ClawdMomentBlock kind={done ? 'done' : 'thinking'} icon={Icon} />)}
      <div className={cn(!compact && !picture && '-mt-1')}>
        <p className={picture ? 'mt-2 text-heading font-bold tracking-tight text-foreground' : 'text-sm font-medium text-foreground'}>{title}</p>
        {description && <p className="mx-auto mt-1 max-w-[42ch] text-body leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action && (
        <Button type="button" size="sm" onClick={action.onClick} className="mt-1 gap-1.5">
          {ActionIcon && <ActionIcon className="h-4 w-4" />}
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** Grey rows standing in for what is loading, so the page does not jump when it arrives.
    Should it take longer than a moment, Clawd is asleep over them (.ltm-waiting). */
export function LoadingStateBlock({ rows = 4, label = 'Loading', bare = false }: {
  rows?: number
  label?: string
  /** Inside a panel or a window that is already there: the rows alone, with no panel of their own. */
  bare?: boolean
}) {
  return (
    <div role="status" aria-label={label} className={cn('relative divide-y divide-border/60 overflow-hidden', !bare && WORKSPACE_PANEL_CLASS_BLOCK)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-3.5 py-3">
          <div className="h-3 rounded-full bg-muted" style={{ width: `${38 - (index % 3) * 9}%` }} />
          <div className="ml-auto h-3 w-12 rounded-full bg-muted" />
        </div>
      ))}
      {rows >= 4 && <div className="ltm-waiting absolute inset-0 flex items-center justify-center border-0"><div className="bg-card px-14 py-2"><ClawdMomentBlock kind="waiting" /></div></div>}
    </div>
  )
}

/** Something failed: what, why in plain words, and a way to try again. */
export function ErrorStateBlock({
  title = 'This could not be loaded',
  description,
  onRetry,
  compact = false,
}: {
  title?: string
  description?: ReactNode
  onRetry?: () => void
  /** Inside a panel or a column, where the full size would shout. */
  compact?: boolean
}) {
  return (
    <div role="alert" className={cn('flex flex-col items-center rounded-panel border border-destructive-vivid/30 bg-destructive-vivid/[0.04] px-6 text-center', compact ? 'gap-2 py-5' : 'gap-3 py-10')}>
      <APP_ICONS.error className="h-6 w-6 text-destructive" />
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description && <p className="mx-auto mt-1 max-w-[52ch] text-body leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry} className="gap-1.5">
          <APP_ICONS.refresh className="h-4 w-4" />
          Try again
        </Button>
      )}
    </div>
  )
}

export type BannerToneBlock = 'info' | 'good' | 'warn' | 'bad'

const BANNER_TONE: Record<BannerToneBlock, { box: string; icon: ComponentType<{ className?: string }>; iconClass: string }> = {
  info: { box: 'border-border/70 bg-muted/40', icon: Info, iconClass: 'text-muted-foreground' },
  good: { box: 'border-success-vivid/30 bg-success-vivid/[0.06]', icon: APP_ICONS.done, iconClass: 'text-success-strong' },
  warn: { box: 'border-warning-vivid/40 bg-warning-vivid/[0.07]', icon: APP_ICONS.warning, iconClass: 'text-warning-strong' },
  bad: { box: 'border-destructive-vivid/40 bg-destructive-vivid/[0.06]', icon: APP_ICONS.error, iconClass: 'text-destructive-strong' },
}

/** A message that stays on the page until its cause is gone (a notice is for one that passes). */
export function BannerBlock({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: BannerToneBlock
  title?: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
}) {
  const { box, icon: Icon, iconClass } = BANNER_TONE[tone]
  return (
    <div role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-panel border px-3.5 py-3', box)}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} />
      <div className="min-w-0 flex-1 text-body leading-relaxed text-foreground">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-muted-foreground')}>{children}</div>}
      </div>
      {action && (
        <Button type="button" size="sm" variant="outline" onClick={action.onClick} className="shrink-0">
          {action.label}
        </Button>
      )}
    </div>
  )
}

/**
 * Files that are in the tab's folder but could not be read. They are shown,
 * never hidden: the person's data is in them, and the fix is to open the file.
 */
export function UnreadableFilesBlock({
  files,
  onOpen,
}: {
  files: TabUnreadableFileBlock[]
  /** Open a file in the app (pass the function from `useOpenVaultFile`). */
  onOpen?: (path: string) => void
}) {
  if (files.length === 0) return null
  return (
    <BannerBlock tone="warn" title={files.length === 1 ? 'One file could not be read' : `${files.length} files could not be read`}>
      <p>Nothing in them was changed. Open a file to fix it and it will appear here again.</p>
      <ul className="mt-1.5 space-y-0.5">
        {files.map(file => (
          <li key={file.path} className="truncate">
            {onOpen ? (
              <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => onOpen(file.path)}>
                {file.path.split('/').pop()}
              </button>
            ) : <span className="font-medium text-foreground">{file.path.split('/').pop()}</span>}
            <span className="text-muted-foreground"> · {file.reason}</span>
          </li>
        ))}
      </ul>
    </BannerBlock>
  )
}

/**
 * The three moments of anything loaded, in one wrapper. Give it what a data
 * hook returns and what to show when there is nothing; its children are shown
 * only when there is something:
 *
 *   <DataStateBlock status={books.status} error={books.error} onRetry={books.reload}
 *     unreadable={books.unreadable} isEmpty={books.records.length === 0}
 *     empty={<EmptyStateBlock title="No books yet" action={…} />}>
 *     <DataTableBlock … />
 *   </DataStateBlock>
 */
export function DataStateBlock({
  status,
  error,
  onRetry,
  isEmpty,
  empty,
  unreadable = [],
  onOpenFile,
  loadingRows,
  children,
}: {
  status: TabLoadStatusBlock
  error?: string | null
  onRetry?: () => void
  isEmpty: boolean
  empty: ReactNode
  unreadable?: TabUnreadableFileBlock[]
  onOpenFile?: (path: string) => void
  loadingRows?: number
  children: ReactNode
}) {
  if (status === 'loading') return <LoadingStateBlock rows={loadingRows} />
  if (status === 'error') return <ErrorStateBlock description={error} onRetry={onRetry} />
  return (
    <>
      <UnreadableFilesBlock files={unreadable} onOpen={onOpenFile} />
      {isEmpty ? empty : children}
    </>
  )
}

/** How far along something is. `value` runs from 0 to 1. */
export function ProgressBarBlock({
  value,
  label,
  detail,
  tone = 'plain',
}: {
  value: number
  label?: string
  /** Right of the label: "3 of 12", "42%". */
  detail?: ReactNode
  tone?: 'plain' | 'good' | 'warn' | 'bad'
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  const fill = tone === 'good' ? 'bg-success-vivid' : tone === 'warn' ? 'bg-warning-vivid' : tone === 'bad' ? 'bg-destructive-vivid' : 'bg-foreground'
  return (
    <div>
      {(label || detail) && (
        <div className="mb-1 flex items-baseline justify-between gap-3 text-label">
          {label && <span className="font-medium text-foreground">{label}</span>}
          {detail && <span className="tabular-nums text-muted-foreground">{detail}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div className={cn('h-full rounded-full transition-[width] duration-300 ease-out', fill)} style={{ width: `${clamped * 100}%` }} />
      </div>
    </div>
  )
}
