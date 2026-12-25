import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Check, ChevronLeft, ChevronRight, Folder } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

import { cn } from '@/lib/utils'
import FolderTreePickerBlock from '@/components/lego_blocks/integrations/FolderTreePickerBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import InlineEditorBlock, { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { NOTE_KINDS_BLOCK, type NoteKindBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

// What this note is and where it lives — the breadcrumb, opened up and made
// editable (2026-10-29). It replaced a five-section form whose first row
// repeated the breadcrumb it hung from, whose File name field repeated it a
// third time, and whose folder picking was spread over four overlapping lists.
//
// Two views, pushed like an iOS settings pane: the note (Name / Folder / Type)
// and the folder picker. Rows are an inspector, label left and value right, so
// the panel reads as three facts rather than a form to fill in. New note is
// not here: it is an action, not a property, and lives in the title bar.

export interface NoteSettingsPanelBlockProps {
  isTodo: boolean
  /** File name, with or without `.md` — shown without it. */
  filename: string
  /** Once the name is typed. False: it keeps the one it had. */
  onRename: (value: string) => Promise<boolean>
  todoDate: string
  onTodoDateChange: (value: string) => void
  todoItemCount: number
  noteKind: NoteKindBlock
  onNoteKindChange: (kind: NoteKindBlock) => void
  folder: string
  suggestedFolders: string[]
  onPickFolder: (path: string) => void
  loadingTarget: boolean
  /** Phone: finger-sized rows, and Folder opens the host's sheet instead of
   *  pushing the in-panel picker (a sheet already has the whole screen). */
  touch?: boolean
  onOpenFolderSheet?: () => void
}

function splitFolderBlock(path: string): { leaf: string; parent: string } {
  const at = path.lastIndexOf('/')
  return at < 0 ? { leaf: path, parent: '' } : { leaf: path.slice(at + 1), parent: path.slice(0, at) }
}

const SECTION_LABEL_CLASS = 'px-3 pb-1.5 pt-4 text-label leading-4 font-medium text-muted-foreground'

export function NoteSettingsPanelBlock(props: NoteSettingsPanelBlockProps) {
  const [view, setView] = useState<'note' | 'folder'>('note')
  // Which way the last change went, so returning slides from the left.
  const [entered, setEntered] = useState<'push' | 'pop' | null>(null)

  const openFolder = () => {
    if (props.onOpenFolderSheet) { props.onOpenFolderSheet(); return }
    setEntered('push')
    setView('folder')
  }
  const backToNote = () => {
    setEntered('pop')
    setView('note')
  }

  return view === 'folder'
    ? (
      <FolderPickerViewBlock
        key="folder"
        folder={props.folder}
        suggested={props.suggestedFolders}
        onBack={backToNote}
        onPick={(path) => {
          props.onPickFolder(path)
          backToNote()
        }}
      />
    )
    : (
      <div key="note" className={cn(props.touch ? 'px-3 py-3' : 'px-4 py-4', entered === 'pop' && 'ltm-panel-pop')}>
        <NoteViewBlock {...props} onOpenFolder={openFolder} />
      </div>
    )
}

function RowBlock({ label, touch, wraps, children }: { label: string; touch?: boolean; /** What it holds has a width of its own: with larger text it goes under the label. */ wraps?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex items-center gap-4 rounded-lg px-3', touch ? 'min-h-14' : 'min-h-12', wraps && 'large-text:flex-wrap large-text:gap-y-2 large-text:py-2')}>
      <span className={cn('w-[calc(4rem*var(--grow-text,1))] shrink-0 text-muted-foreground', touch ? 'text-lead leading-6' : 'text-reading leading-5')}>{label}</span>
      <div className={cn('flex min-w-0 flex-1 items-center', wraps && 'large-text:min-w-fit')}>{children}</div>
    </div>
  )
}

function NoteViewBlock(props: NoteSettingsPanelBlockProps & { onOpenFolder: () => void }) {
  useEffect(() => { preloadInlineEditorBlock() }, [])
  // 16px on touch: iOS zooms the page into any focused field smaller than that.
  const textSize = props.touch ? 'text-lead leading-6' : 'text-reading leading-5'
  const { leaf, parent } = splitFolderBlock(props.folder)
  // Hover/focus tint instead of a box: the value reads as text until you
  // reach for it, which is what makes the rows an inspector and not a form.
  const fieldClass = cn(
    '-mx-2 min-w-0 flex-1 rounded-md bg-transparent px-2 outline-none transition-colors hover:bg-muted/60 focus:bg-muted/80',
    props.touch ? 'h-11' : 'h-9',
    textSize,
  )

  return (
    <>
      {props.isTodo ? (
        <RowBlock label="Date" touch={props.touch}>
          <InputBlock bare
            type="date"
            value={props.todoDate}
            onChange={(event) => props.onTodoDateChange(event.target.value)}
            aria-label="To do date"
            className={fieldClass}
          />
        </RowBlock>
      ) : (
        <RowBlock label="Name" touch={props.touch}>
          <NoteNameFieldBlock
            name={props.filename.replace(/\.md$/i, '')}
            onRename={props.onRename}
            className={cn(
              '-mx-2 flex min-w-0 flex-1 items-center overflow-hidden rounded-md px-2 transition-colors hover:bg-muted/60 focus-within:bg-muted/80',
              props.touch ? 'h-11' : 'h-9',
              textSize,
            )}
          />
          <span className={cn('shrink-0 pl-1 text-muted-foreground', textSize)}>.md</span>
        </RowBlock>
      )}

      <button
        type="button"
        onClick={props.onOpenFolder}
        className={cn(
          'ltm-motion-fast flex w-full items-center gap-4 rounded-lg px-3 text-left transition-colors hover:bg-muted/60',
          props.touch ? 'min-h-14' : 'min-h-12',
        )}
      >
        <span className={cn('w-[calc(4rem*var(--grow-text,1))] shrink-0 text-muted-foreground', textSize)}>Folder</span>
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="ltm-explorer-folder-row contents" data-path={props.folder}>
            <Folder className="ltm-explorer-glyph ltm-explorer-folder-icon h-4 w-4 shrink-0 text-tone-blue-vivid" />
          </span>
          {props.folder ? (
            <span className={cn('flex min-w-0 items-baseline gap-2', textSize)}>
              <span className="shrink-0 text-foreground">{leaf}</span>
              {parent && <span className="truncate text-body text-muted-foreground">{parent}</span>}
            </span>
          ) : (
            <span className={cn('text-muted-foreground', textSize)}>Choose a folder…</span>
          )}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
      </button>

      <RowBlock label="Type" touch={props.touch} wraps>
        {/* The app's own segmented control, at row scale — a bespoke one here
            was the only switch in the app shaped like it (2026-10-29). */}
        <WorkspaceSegmentedBlock
          value={props.noteKind}
          onChange={props.onNoteKindChange}
          options={NOTE_KINDS_BLOCK.map(kind => ({ value: kind.id, label: kind.label }))}
          ariaLabel="Note type"
          size={props.touch ? 'lg' : 'md'}
        />
      </RowBlock>

      {(props.isTodo || props.loadingTarget) && (
        <p className="px-3 pb-2 pt-1 text-body leading-relaxed text-muted-foreground">
          {props.loadingTarget
            ? 'Opening the note already in this folder…'
            : `Each line becomes a task — ${props.todoItemCount} so far.`}
        </p>
      )}
    </>
  )
}

/** The name is taken when it is typed out: Enter, or going elsewhere, also when the panel closes. Not at every
 *  key: each one would be another file. */
export function NoteNameFieldBlock({ name, onRename, className }: { name: string; onRename: (name: string) => Promise<boolean>; className?: string }) {
  const typedRef = useRef(name)
  /** Goes up when a name was refused: the field shows the old one again. */
  const [refusals, setRefusals] = useState(0)
  useEffect(() => { typedRef.current = name }, [name, refusals])
  const take = () => {
    const typed = typedRef.current.trim()
    if (typed === name) return
    typedRef.current = name // Enter, and then the focus leaves: once
    void onRename(typed).then((isDone) => { if (!isDone) setRefusals(count => count + 1) })
  }
  const takeRef = useRef(take)
  takeRef.current = take
  useEffect(() => () => takeRef.current(), [])
  return (
    <InlineEditorBlock
      key={refusals}
      value={name}
      onChange={(next) => { typedRef.current = next }}
      onCommit={take}
      onBlur={take}
      onCancel={() => { typedRef.current = name; setRefusals(count => count + 1) }}
      markdown={false}
      ariaLabel="Note name"
      className={className}
    />
  )
}

function FolderPickerViewBlock({
  folder,
  suggested,
  onBack,
  onPick,
}: {
  folder: string
  suggested: string[]
  onBack: () => void
  onPick: (path: string) => void
}) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const shownSuggestions = needle
    ? suggested.filter(path => path.toLowerCase().includes(needle))
    : suggested

  return (
    <div className="ltm-panel-push flex max-h-[min(56rem,78vh)] flex-col">
      <div className="flex shrink-0 items-center gap-1.5 px-4 pt-4">
        <IconButtonBlock icon={ChevronLeft} label="Back to note settings" size="lg" onClick={onBack} />
        <span className="text-reading leading-5 font-medium text-foreground">Choose a folder</span>
      </div>

      <div className="shrink-0 px-5 pb-2 pt-3">
        <div className="relative">
          <APP_ICONS.search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <InputBlock bare
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // Escape clears the search first; the panel closes on the next.
              if (event.key === 'Escape' && query) { event.stopPropagation(); event.nativeEvent.stopImmediatePropagation(); setQuery('') }
            }}
            autoFocus
            placeholder="Search folders"
            aria-label="Search folders"
            className="h-10 w-full rounded-control bg-muted/60 pl-9 pr-3 text-body transition-colors focus:bg-muted"
          />
        </div>
      </div>

      {/* Inset scroll region: the rows keep a gutter on both sides and the
          last one stops short of the edge. The explorer's quiet scrollbar —
          thin, and faint until you reach for it — not the app default, which
          read as a grey slab beside the rows (2026-10-29). */}
      <div className="ltm-quiet-scrollbar min-h-0 flex-1 overflow-auto px-4 pb-4">
        {shownSuggestions.length > 0 && (
          <>
            <div className={SECTION_LABEL_CLASS}>Suggested</div>
            {shownSuggestions.map((path) => {
              const { leaf, parent } = splitFolderBlock(path)
              const current = path === folder
              return (
                <button
                  key={path}
                  type="button"
                  aria-current={current || undefined}
                  onClick={() => onPick(path)}
                  title={path}
                  // Explorer row classes + `data-path`: folder colours and the
                  // icon style follow the vault explorer (see FolderTreePickerBlock).
                  data-path={path}
                  className={cn(
                    'ltm-explorer-row ltm-explorer-folder-row flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-reading leading-5 text-foreground/90 transition-colors hover:bg-muted/70',
                    current && 'bg-border/80 text-foreground hover:bg-border/80',
                  )}
                >
                  <Folder className="ltm-explorer-glyph ltm-explorer-folder-icon h-4 w-4 shrink-0 text-tone-blue-vivid" />
                  <span className="shrink-0">{leaf}</span>
                  {parent && <span className="min-w-0 truncate text-body text-muted-foreground">{parent}</span>}
                  {current && <Check className="ml-auto h-4 w-4 shrink-0 text-foreground/80" />}
                </button>
              )
            })}
          </>
        )}

        <div className={SECTION_LABEL_CLASS}>All folders</div>
        <FolderTreePickerBlock
          bare
          filter={query}
          value={folder}
          onChange={onPick}
          maxHeightClassName=""
        />
      </div>
    </div>
  )
}
