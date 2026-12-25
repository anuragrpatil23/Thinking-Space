import type { ComponentType, ReactNode } from 'react'
import { Info, Inbox } from 'lucide-react'
import { useOffersInsteadBlock } from '@/components/lego_blocks/hooks/units/useOfferedByEmptyBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import type { TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import type { TabUnreadableFileBlock } from '@/services/orchestrators/tabDataOrch'
import ClawdMomentBlock from '@/components/lego_blocks/units/ClawdMomentBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { errorWordsBlock } from '@/services/lego_blocks/units/errorWordsBlock'
import { useSaidByBannerBlock } from '@/services/lego_blocks/units/appBannerBlock'
import { cn } from '@/lib/utils'

/** A system's message in words; anything else as it is. */
const inWords = (said: ReactNode): ReactNode => (typeof said === 'string' ? errorWordsBlock(said) : said)

// What a page shows when it has nothing to show yet. Every list, table and
// board has three such moments (still loading, nothing there, something broke)
// and a tab that skips one looks broken at exactly the moment a new person
// first opens it. DataStateBlock handles all three in one line. StateLineBlock is the
// same in one line of text, and ProgressBarBlock is for a wait whose share is known.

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
  children,
}: {
  /** What would be here. At full size Clawd is thinking of it. */
  icon?: ComponentType<{ className?: string }>
  /** In place of the icon, where being done is worth a picture (a MoonStillBlock): the title grows with it. */
  picture?: ReactNode
  /** "No books yet", not "No data". */
  title: string
  /** One sentence on what to do, or what will appear here. */
  description?: ReactNode
  /** `quiet`: an extra, not what the page is waiting for. */
  action?: { label: string; onClick: () => void; icon?: ComponentType<{ className?: string }>; quiet?: boolean }
  /** Inside a panel or a column, where the full size would shout. */
  compact?: boolean
  /** The whole pane is empty: centred in all of it, with no dashed box around it. */
  fill?: boolean
  /** Empty because it is all dealt with, not because nothing has come yet. */
  done?: boolean
  /** In place of `action`, where the one way to add it is a field to type in. */
  children?: ReactNode
}) {
  // The page's header leaves out the same action while this is here.
  useOffersInsteadBlock(compact || action?.quiet ? undefined : action?.label)
  const ActionIcon = action?.icon
  // At full size it is what the page is about.
  const Title = compact ? 'p' : 'h2'
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', fill ? 'h-full min-h-0 flex-1' : 'rounded-panel border border-dashed border-border/70', compact ? 'gap-2 py-6' : 'gap-3 py-14')}>
      {picture ?? (compact ? (
        <div className="flex h-9 w-9 items-center justify-center rounded-control border border-border/60 bg-card text-muted-foreground">
          <Icon className="h-4 w-4" />
        </div>
      ) : <ClawdMomentBlock kind={done ? 'done' : 'thinking'} icon={Icon} />)}
      <div className={cn(!compact && !picture && '-mt-1')}>
        <Title className={picture ? 'mt-2 text-heading font-bold tracking-tight text-foreground' : 'text-reading leading-5 font-medium text-foreground'}>{title}</Title>
        {description && <p className="mx-auto mt-1 max-w-[42ch] text-body leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action && (
        <Button type="button" variant={action.quiet ? 'outline' : 'default'} className="mt-1" onClick={action.onClick}>
          {ActionIcon && <ActionIcon />}
          {action.label}
        </Button>
      )}
      {children}
    </div>
  )
}

/** Mixed from the words' colour, so it is seen on a white card and on the grey page alike. */
const SHAPE = 'rounded-full bg-foreground/[0.07]'

/** As wide as the lines of a paragraph, always the same: a random width would jump at every redraw. */
const TEXT_WIDTHS = ['92%', '98%', '86%', '95%', '61%', '0%', '94%', '89%', '97%', '72%']

/** What stands in for a page or a panel while it loads, in the shape of what will come, so nothing
    jumps when it does. A quick load shows none of it (.ltm-waiting-soon). Should it take longer
    than a moment, Clawd is asleep over it with the words of `label` (.ltm-waiting). */
export function LoadingStateBlock({ shape = 'rows', rows = shape === 'text' ? 8 : 4, label, bare = false }: {
  /** `rows`: a list or a table. `text`: a note or an article. `pane`: what has no shape beforehand
      (a PDF, a picture, a drawing, a page whose code is still coming), centred in all of it. */
  shape?: 'rows' | 'text' | 'pane'
  /** As many as will come. */
  rows?: number
  /** What is being done, in a few words: "Reading the runs". */
  label?: string
  /** Inside a panel or a window that is already there: the rows alone, with no panel of their own. */
  bare?: boolean
}) {
  const clawd = (
    <div className="relative flex flex-col items-center">
      <ClawdMomentBlock kind="waiting" />
      {label && <p className="mt-2 text-body text-muted-foreground">{label}</p>}
      {/* Under the rest, not in it: nothing moves when it comes. A short list has no room for it. */}
      {(shape === 'pane' || rows >= 6) && <p className="ltm-waiting-long absolute top-full mt-1 w-max max-w-[30ch] text-label text-muted-foreground">This is taking longer than usual. A disk or iCloud may be slow to answer.</p>}
    </div>
  )
  // Room for Clawd and his words.
  const long = rows >= (shape === 'text' ? 5 : 4)
  if (shape === 'pane') {
    return (
      <div role="status" aria-label={label ?? 'Loading'} className="ltm-waiting-soon flex h-full min-h-[160px] flex-1 flex-col items-center justify-center px-6 text-center">
        {clawd}
      </div>
    )
  }
  return (
    <div role="status" aria-label={label ?? 'Loading'} className={cn('relative overflow-hidden', shape === 'rows' && !bare && WORKSPACE_PANEL_CLASS_BLOCK)}>
      <div className={cn(long ? 'ltm-waiting-gap' : 'ltm-waiting-soon', shape === 'rows' ? 'divide-y divide-border/60' : 'space-y-3')}>
        {Array.from({ length: rows }, (_, index) => shape === 'text' ? (
          <div key={index} className={cn('h-3.5', SHAPE)} style={{ width: TEXT_WIDTHS[index % TEXT_WIDTHS.length] }} />
        ) : (
          <div key={index} className="flex items-center gap-3 px-3.5 py-3">
            <div className={cn('h-3', SHAPE)} style={{ width: `${38 - (index % 3) * 9}%` }} />
            <div className={cn('ml-auto h-3 w-12', SHAPE)} />
          </div>
        ))}
      </div>
      {long
        ? <div className="ltm-waiting absolute inset-0 flex flex-col items-center justify-center">{clawd}</div>
        : label && <span className="sr-only">{label}</span>}
    </div>
  )
}

function LineMarkBlock({ kind }: { kind: 'failed' | 'done' }) {
  const Icon = kind === 'failed' ? APP_ICONS.error : APP_ICONS.done
  return <Icon aria-hidden className={cn('h-3.5 w-3.5 shrink-0', kind === 'failed' ? 'text-destructive' : 'text-success-strong')} />
}

/**
 * One line, where a whole state would shout: a folder in a tree, a menu, a card, the end of a list.
 * All four take the same room, so one takes another's place without a jump:
 *
 *   waiting   the turning mark, and what is being done: "Reading the folder…"
 *   empty     what would be here, or what to do: "No tags yet."
 *   failed    what did not work, with `action` to try again
 *   done      it is finished, where the person was waiting for it
 */
export function StateLineBlock({ kind, children, action, inline = false, className }: {
  kind: 'waiting' | 'empty' | 'failed' | 'done'
  children: ReactNode
  action?: { label: string; onClick: () => void }
  /** Inside a line or a cell that has its own room: no padding of its own. */
  inline?: boolean
  /** Where it stands (an indent), not how it looks. */
  className?: string
}) {
  const said = useSaidByBannerBlock(kind === 'failed' ? children : null, action?.label === 'Try again' ? action.onClick : undefined)
  if (said) return null
  return (
    <span
      role={kind === 'failed' ? 'alert' : 'status'}
      className={cn('items-center gap-2 text-body text-muted-foreground', inline ? 'inline-flex' : 'flex min-h-8 px-3 py-1.5', kind === 'waiting' && 'ltm-waiting-soon', className)}
    >
      {kind === 'waiting' && <SpinnerBlock />}
      {(kind === 'failed' || kind === 'done') && <LineMarkBlock kind={kind} />}
      <span className={cn('min-w-0', kind === 'failed' && 'text-foreground')}>{kind === 'failed' ? inWords(children) : children}</span>
      {action && (
        <button type="button" onClick={action.onClick} className="ltm-touch-reach shrink-0 rounded-sm font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {action.label}
        </button>
      )}
    </span>
  )
}

/** Something failed: what, why in plain words, and a way to try again. */
export function ErrorStateBlock({
  title = 'This could not be loaded',
  description,
  onRetry,
  action,
  compact = false,
  fill = false,
}: {
  title?: string
  description?: ReactNode
  onRetry?: () => void
  /** Another way on, beside trying again. */
  action?: { label: string; onClick: () => void }
  /** Inside a panel or a column, where the full size would shout. */
  compact?: boolean
  /** The whole pane failed: centred in all of it, with no box around it. */
  fill?: boolean
}) {
  if (useSaidByBannerBlock(description, onRetry)) return null
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 text-center', fill ? 'h-full min-h-0 flex-1 justify-center' : 'rounded-panel border border-destructive-vivid/30 bg-destructive-vivid/[0.04]', compact ? 'gap-2 py-5' : 'gap-3 py-10')}>
      <APP_ICONS.error className="h-6 w-6 text-destructive" />
      <div>
        <p className="text-reading leading-5 font-medium text-foreground">{title}</p>
        {description && <p title={typeof description === 'string' && errorWordsBlock(description) !== description ? description : undefined} className="mx-auto mt-1 max-w-[52ch] text-body leading-relaxed text-muted-foreground">{inWords(description)}</p>}
      </div>
      {(onRetry || action) && (
        <div className="flex flex-wrap justify-center gap-2">
          {onRetry && (
            <Button type="button" variant="outline" onClick={onRetry}>
              <APP_ICONS.refresh />
              Try again
            </Button>
          )}
          {action && <Button type="button" variant="outline" onClick={action.onClick}>{action.label}</Button>}
        </div>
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
  otherAction,
}: {
  tone?: BannerToneBlock
  title?: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
  /** A second way on. The two then stand under the words, where a phone has room for them. */
  otherAction?: { label: string; onClick: () => void }
}) {
  const { box, icon: Icon, iconClass } = BANNER_TONE[tone]
  const button = (does: { label: string; onClick: () => void }) => (
    <Button type="button" variant="outline" className="shrink-0" onClick={does.onClick}>
      {does.label}
    </Button>
  )
  return (
    <div role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-panel border px-3.5 py-3', box)}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} />
      <div className="min-w-0 flex-1 text-body leading-relaxed text-foreground">
        {title && <p className="font-medium">{inWords(title)}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-muted-foreground')}>{inWords(children)}</div>}
        {otherAction && <div className="mt-2.5 flex flex-wrap gap-2">{action && button(action)}{button(otherAction)}</div>}
      </div>
      {action && !otherAction && button(action)}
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
            <span className="text-muted-foreground"> · {errorWordsBlock(file.reason)}</span>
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
  loadingLabel,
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
  /** What is being read, in a few words: "Reading your books". */
  loadingLabel?: string
  children: ReactNode
}) {
  if (status === 'loading') return <LoadingStateBlock rows={loadingRows} label={loadingLabel} />
  if (status === 'error') return <ErrorStateBlock description={error} onRetry={onRetry} />
  return (
    <>
      <UnreadableFilesBlock files={unreadable} onOpen={onOpenFile} />
      {isEmpty ? empty : children}
    </>
  )
}

/**
 * How far along something is. `value` runs from 0 to 1; `null` while it is not known yet: the mark
 * turns beside the words and the bar stays empty, so it begins to fill in the same place. When the
 * share will never be known there is no bar: say what is being done (StateLineBlock).
 */
export function ProgressBarBlock({
  value,
  label,
  detail,
  tone = 'plain',
  thin = false,
}: {
  value: number | null
  label?: string
  /** Right of the label: "3 of 12", "42%". */
  detail?: ReactNode
  /** `plain` is the accent the person chose. `good` when all is done, `bad` when it stopped; `detail` says so too. */
  tone?: 'plain' | 'good' | 'warn' | 'bad'
  /** The bar alone, 2px, along the edge of a line or a card that has the words. */
  thin?: boolean
}) {
  const known = value !== null
  const clamped = Math.max(0, Math.min(1, known && Number.isFinite(value) ? value : 0))
  // The accent can be green or red too, so the end is told by a mark and the words as well.
  const ended = tone === 'bad' ? 'failed' : tone === 'good' && clamped === 1 ? 'done' : null
  return (
    <div>
      {!thin && (label || detail) && (
        <div className="mb-1 flex items-center justify-between gap-3 text-label">
          {label && <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">{!known && <SpinnerBlock className="h-3 w-3" />}{ended && <LineMarkBlock kind={ended} />}<span className="min-w-0">{label}</span></span>}
          {detail && <span className="tabular-nums text-muted-foreground">{detail}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={known ? Math.round(clamped * 100) : undefined}
        aria-valuetext={typeof detail === 'string' ? detail : undefined}
        className={cn('overflow-hidden bg-foreground/10', thin ? 'h-0.5' : 'h-1.5 rounded-full')}
      >
        {/* Slid in, not widened: that needs no layout. */}
        <div className={cn('ltm-bar-fill h-full w-full transition-transform duration-300 ease-out motion-reduce:transition-none', !thin && 'rounded-full')} data-tone={tone} style={{ transform: `translateX(${clamped * 100 - 100}%)` }} />
      </div>
    </div>
  )
}
