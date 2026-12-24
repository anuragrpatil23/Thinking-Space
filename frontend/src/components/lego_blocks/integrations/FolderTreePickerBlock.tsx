import { useState } from 'react'
import { FieldActionBlock } from '@/components/lego_blocks/units/ui/ComposerBlock'
import { Check, ChevronRight, Folder, FolderOpen, FolderPlus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'
import { useFolderTreeBlock } from '@/components/lego_blocks/hooks/shared/useFolderTreeBlock'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// A small vault explorer for picking a destination folder.
//
// Replaces the cascading dropdown stack (2026-07-31). That design needed a
// separate widget per job — one <select> per level, a "Go deeper" toggle, a
// free-text "add folder segment" field, and a "destination preview" line —
// because a dropdown cannot show a path. A tree shows the shape directly, so
// the selected node *is* the preview and the scaffolding disappears.
//
// Deliberately not `VaultExplorerBlock`: that renders files, drag-and-drop,
// context menus and previews at ~2k lines. Picking a folder needs folders.

interface FolderTreeRowProps {
  row: { path: string; name: string; depth: number }
  isSelected: boolean
  /** On the way down to the selection. */
  isAncestor: boolean
  isExpanded: boolean
  isLoading: boolean
  onToggle: (path: string) => void
  onSelect: (path: string) => void
}

// Explorer rows, not a look-alike (2026-10-29): the same classes and
// `data-path` the vault explorer uses, so the app-wide folder colour
// rules and the filled/outline icon preference (App.tsx,
// styles/explorer.css) apply here untouched, along with its indent, tints and
// selection colour.
function BareRow({ row, isSelected, isAncestor, isExpanded, isLoading, onToggle, onSelect }: FolderTreeRowProps) {
  return (
    <div
      data-path={row.path}
      data-selected={isSelected ? 'true' : undefined}
      className={cn(
        'ltm-explorer-row ltm-explorer-folder-row flex w-full items-center gap-1 rounded-md pr-2 text-reading leading-5 text-foreground/90 transition-colors hover:bg-muted/70',
        isSelected
          ? 'bg-border/80 text-foreground hover:bg-border/80'
          : (isExpanded || isAncestor) && 'bg-muted/50',
      )}
      style={{ paddingLeft: `${4 + row.depth * 14}px` }}
    >
      <button
        type="button"
        onClick={() => onToggle(row.path)}
        aria-label={isExpanded ? `Collapse ${row.name}` : `Expand ${row.name}`}
        className="shrink-0 rounded p-1"
      >
        {isLoading
          ? <SpinnerBlock className="h-3.5 w-3.5 text-muted-foreground" />
          : <ChevronRight className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', isExpanded && 'rotate-90')} />}
      </button>
      <button
        type="button"
        onClick={() => onSelect(row.path)}
        title={row.path}
        className="flex min-w-0 flex-1 items-center gap-1.5 py-2 text-left"
      >
        {isExpanded
          ? <FolderOpen className="ltm-explorer-glyph ltm-explorer-folder-icon h-4 w-4 shrink-0 text-tone-blue-vivid" />
          : <Folder className="ltm-explorer-glyph ltm-explorer-folder-icon h-4 w-4 shrink-0 text-tone-blue-vivid" />}
        <span className="truncate pl-0.5">{row.name}</span>
        {isSelected && <Check className="ml-auto h-4 w-4 shrink-0 text-foreground/80" />}
      </button>
    </div>
  )
}

/** A row of the boxed tree. */
function BoxedRow({ row, isSelected, isAncestor, isExpanded, isLoading, onToggle, onSelect }: FolderTreeRowProps) {
  return (
    <div
      className={cn(
        'ltm-motion-fast flex items-center gap-1 rounded-md pr-1 transition-colors',
        isSelected
          ? cn(SELECTED_ITEM_CLASS_BLOCK, 'font-semibold text-foreground')
          // The trail down to the selection, lighter than the selection
          // itself — it shows the path being built without competing
          // with the folder actually chosen.
          : isAncestor
            ? 'bg-muted/70 font-medium text-foreground'
            : 'hover:bg-muted',
      )}
      style={{ paddingLeft: `${row.depth * 0.85}rem` }}
    >
      <button
        type="button"
        onClick={() => onToggle(row.path)}
        aria-label={isExpanded ? `Collapse ${row.name}` : `Expand ${row.name}`}
        className="shrink-0 rounded p-1 opacity-60 transition-opacity hover:opacity-100"
      >
        {isLoading
          ? <SpinnerBlock className="h-3 w-3" />
          : <ChevronRight className={cn('h-3 w-3 transition-transform', isExpanded && 'rotate-90')} />}
      </button>
      <button
        type="button"
        onClick={() => onSelect(row.path)}
        title={row.path}
        className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-reading leading-5"
      >
        {isExpanded
          ? <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-70" />
          : <Folder className="h-3.5 w-3.5 shrink-0 opacity-70" />}
        <span className="truncate">{row.name}</span>
      </button>
    </div>
  )
}

/** Under the tree: a new folder inside the chosen one. */
function NewFolderBlock({ value, createFolder, onCreated }: { value: string; createFolder: (name: string) => Promise<string>; onCreated: (path: string) => void }) {
  const [creating, setCreating] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [createError, setCreateError] = useState('')

  const close = () => { setCreating(false); setNewFolderName(''); setCreateError('') }

  const handleCreateFolder = async () => {
    const name = newFolderName.trim().replace(/^\/+|\/+$/g, '')
    if (!name) return
    if (!value) {
      setCreateError('Pick a parent folder first.')
      return
    }

    let target: string
    try {
      target = await createFolder(name)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create the folder.')
      return
    }
    close()
    onCreated(target)
  }

  return (
    <div className="shrink-0 space-y-1.5">
      {creating ? (
        <div className="flex gap-1.5">
          <FieldActionBlock
            className="flex-1"
            autoFocus
            value={newFolderName}
            onChange={(next) => { setNewFolderName(next); setCreateError('') }}
            onAction={() => void handleCreateFolder()}
            onCancel={close}
            actionLabel="Create"
            canAct={Boolean(newFolderName.trim() && value)}
            placeholder={value ? `New folder in ${value.split('/').pop()}` : 'Pick a parent folder first'}
            ariaLabel="New folder name"
          />
          <Button
            type="button"
            variant="outline"
            onClick={close}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" className="max-w-full" onClick={() => setCreating(true)}>
          <FolderPlus />
          <span className="truncate">New folder{value ? ` in ${value.split('/').pop()}` : ''}</span>
        </Button>
      )}
      {createError && <p className="text-caption text-destructive">{createError}</p>}
    </div>
  )
}

export interface FolderTreePickerBlockProps {
  /** Currently selected folder path. Empty string means nothing chosen yet. */
  value: string
  onChange: (path: string) => void
  /** Rows to render before any scrolling kicks in. */
  maxHeightClassName?: string
  className?: string
  /** Controlled filter. When given, the tree drops its own search field — the
   *  host has one search for everything it lists (the note settings panel
   *  filters its suggestions and this tree from one field). */
  filter?: string
  /** Flat, frameless rows with a quiet selection (tint + check), for hosts
   *  that are already a framed surface. The boxed default stays for the rest. */
  bare?: boolean
}

export default function FolderTreePickerBlock({
  value,
  onChange,
  maxHeightClassName = 'max-h-[46vh]',
  className,
  filter: controlledFilter,
  bare = false,
}: FolderTreePickerBlockProps) {
  const [ownFilter, setFilter] = useState('')
  const filter = controlledFilter ?? ownFilter
  const {
    rows, ancestorSet, normalizedFilter, rootLoading, expanded, loading, toggleExpanded, handleSelect, createFolder,
  } = useFolderTreeBlock(value, onChange, filter)
  const Row = bare ? BareRow : BoxedRow

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)}>
      {controlledFilter === undefined && (
      <div className="relative shrink-0">
        <APP_ICONS.search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
        <InputBlock
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter folders"
          aria-label="Filter folders"
          className="h-9 w-full pl-8 pr-2.5 text-reading leading-5"
        />
      </div>
      )}

      <div className={cn(
        'min-h-0 flex-1 overflow-auto',
        bare ? '' : 'rounded-control border border-border/60 bg-background p-1',
        maxHeightClassName,
      )}>
        {rootLoading && (
          <StateLineBlock kind="waiting">Reading your folder</StateLineBlock>
        )}

        {!rootLoading && rows.length === 0 && (
          <StateLineBlock kind="empty">{normalizedFilter ? `No folder matches “${filter.trim()}”.` : 'No folders here.'}</StateLineBlock>
        )}

        {rows.map((row) => (
          <Row
            key={row.path}
            row={row}
            isSelected={row.path === value}
            isAncestor={ancestorSet.has(row.path)}
            isExpanded={expanded.has(row.path)}
            isLoading={loading.has(row.path)}
            onToggle={toggleExpanded}
            onSelect={handleSelect}
          />
        ))}
      </div>

      <NewFolderBlock value={value} createFolder={createFolder} onCreated={onChange} />
    </div>
  )
}
