// The rows of the iPhone's files (PhoneFilesBlock): a file, with when it was changed and how it begins, and
// a folder, whose name goes into it and whose arrow folds it open in place.
import { isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import type { ReactNode, Ref } from 'react'
import { ChevronRight } from 'lucide-react'
import { explorerFileIconColorBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import ExplorerFolderIconBlock from '@/components/lego_blocks/units/ExplorerFolderIconBlock'
import HighlightedNameBlock from '@/components/lego_blocks/units/HighlightedNameBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { SwipeRowBlock, type SwipeActionBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
import { getFileIcon } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { cn } from '@/lib/utils'
import { phoneFileWhenBlock, type PhoneFileLineBlock } from '@/services/lego_blocks/units/phoneFileWordsBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'

/** A hairline from the words to the card's edge, and none under the last row. */
const LINE = 'after:pointer-events-none after:absolute after:bottom-0 after:right-0 after:h-px after:bg-border/60 last:after:hidden'
const PRESSED = 'transition-colors active:bg-foreground/[0.06]'
const INDENT_PX = 20

interface RowPropsBlock {
  path: string
  /** What a push to the left shows: Move and Delete. */
  actions?: SwipeActionBlock[]
  onHold?: (at: { x: number; y: number }) => void
  rowRef?: Ref<HTMLButtonElement>
  /** The name being typed, in place of the name. */
  rename?: ReactNode
}

export function PhoneFileRowBlock({ path, line, where, tokens, onOpen, actions, onHold, rowRef, rename }: RowPropsBlock & {
  /** Null while the index does not have it. */
  line: PhoneFileLineBlock | null
  /** Said when it has no words, or first where files of several folders stand together. */
  where?: string
  tokens: readonly string[]
  onOpen: () => void
}) {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const isNote = /(?<!\.excalidraw)\.md$/i.test(name)
  const Icon = getFileIcon(name)
  const ending = isNote ? '' : name.slice(shownFileNameBlock(name).length).split('.').filter(Boolean)[0]?.toUpperCase() ?? ''
  const isDrawing = ending === 'EXCALIDRAW'
  const says = [line && phoneFileWhenBlock(line.changedAt), (isDrawing ? 'Drawing' : line?.words || ending) || where].filter(Boolean)
  return (
    <SwipeRowBlock onCard trailing={rename ? [] : actions} onLongPress={rename ? undefined : onHold} moreLabel={`More for ${shownFileNameBlock(name)}`} className={cn(LINE, 'after:left-4')}>
      {rename ? <div className="flex min-h-[62px] items-center px-4">{rename}</div> : (
        <button ref={rowRef} type="button" data-path={path} onClick={onOpen} className={cn('block min-h-[62px] w-full px-4 py-2.5 text-left', PRESSED)}>
          <span className="flex min-w-0 items-center gap-2">
            {!isNote && <Icon aria-hidden="true" className={cn('h-4 w-4 shrink-0', explorerFileIconColorBlock(name, false))} />}
            <HighlightedNameBlock className="truncate text-section font-semibold text-foreground" text={shownFileNameBlock(name)} tokens={tokens} />
          </span>
          <span className="mt-0.5 line-clamp-1 text-title font-normal text-muted-foreground">
            {/* The space is for VoiceOver, which read the time and the words as one. */}
            {says.map((said, at) => <span key={at} className={cn(at > 0 && 'ml-1')}>{at > 0 && ' '}{said}</span>)}&nbsp;
          </span>
        </button>
      )}
    </SwipeRowBlock>
  )
}

/** A file written for AI (CLAUDE.md): one short line, its day at the end. */
export function PhoneAiFileRowBlock({ path, changedAt, onOpen, actions, onHold, rowRef, rename }: RowPropsBlock & { changedAt: number | undefined; onOpen: () => void }) {
  const name = shownFileNameBlock(path.slice(path.lastIndexOf('/') + 1))
  return (
    <SwipeRowBlock onCard trailing={rename ? [] : actions} onLongPress={rename ? undefined : onHold} moreLabel={`More for ${name}`} className={cn(LINE, 'after:left-[3.25rem]')}>
      {rename ? <div className="flex min-h-[46px] items-center px-4">{rename}</div> : (
        <button ref={rowRef} type="button" data-path={path} onClick={onOpen} className={cn('flex min-h-[46px] w-full items-center gap-3 px-4 py-2 text-left', PRESSED)}>
          <APP_ICONS.ai aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-section text-foreground">{name}</span>
          {changedAt !== undefined && <span className="shrink-0 text-title font-normal text-muted-foreground">{' '}{phoneFileWhenBlock(changedAt)}</span>}
        </button>
      )}
    </SwipeRowBlock>
  )
}

export function PhoneFolderRowBlock({ path, depth, count, isOpen, onEnter, onFold, where, tokens, actions, onHold, rowRef, rename }: RowPropsBlock & {
  depth: number
  /** How many files are in it, at any depth; null while that is not known. */
  count: number | null
  isOpen: boolean
  onEnter: () => void
  /** Only for a folder that holds folders. */
  onFold?: () => void
  /** The folder it is in, where the list does not show that. */
  where?: string
  tokens: readonly string[]
}) {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return (
    <SwipeRowBlock onCard trailing={rename ? [] : actions} onLongPress={rename ? undefined : onHold} moreLabel={`More for ${name}`} className={cn(LINE, 'after:left-[3.25rem]')}>
      <div className="flex min-h-[46px] items-stretch">
        {rename ? <div className="flex min-w-0 flex-1 items-center px-4">{rename}</div> : (
          <button
            ref={rowRef} type="button" data-path={path} data-open={onFold ? isOpen : undefined} onClick={onEnter}
            aria-label={`${name}${count === null ? '' : `, ${count} ${count === 1 ? 'file' : 'files'}`}`}
            className={cn('ltm-explorer-folder-row flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 text-left', PRESSED, isInHiddenFolderBlock(path) && 'opacity-60')} // the name a folder's colour goes by (App.tsx)
            style={depth > 0 ? { paddingLeft: 16 + depth * INDENT_PX } : undefined}
          >
            <ExplorerFolderIconBlock open={isOpen} className="h-5 w-5 text-tone-blue-vivid" />
            <span className="min-w-0 flex-1">
              <HighlightedNameBlock className="line-clamp-2 text-section leading-snug text-foreground" text={name} tokens={tokens} />
              {where && <span className="block truncate text-body text-muted-foreground">{where}</span>}
            </span>
            {count !== null && <span className="shrink-0 text-title font-normal tabular-nums text-muted-foreground">{count}</span>}
          </button>
        )}
        {/* As wide where there is no arrow, so that the counts stand under each other. */}
        {onFold ? (
          <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} the folders in ${name}`} onClick={onFold} className={cn('flex w-12 shrink-0 items-center justify-center', PRESSED)}>
            <ChevronRight aria-hidden="true" className={cn('h-5 w-5 text-control-on transition-transform duration-200 ease-out motion-reduce:transition-none', isOpen && 'rotate-90')} />
          </button>
        ) : <span className="w-12 shrink-0" />}
      </div>
    </SwipeRowBlock>
  )
}
