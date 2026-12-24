import { useEffect, useState } from 'react'
import { FieldActionBlock } from '@/components/lego_blocks/units/ui/ComposerBlock'
import { ChevronRight } from 'lucide-react'
import { NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import {
  getVaultPathKind,
  type VaultPathKind,
} from '@/services/orchestrators/fileSystemOrch'
import { normalizeSegments } from '@/services/lego_blocks/units/recentFoldersBlock'
import { useCascadingFoldersBlock } from '@/components/lego_blocks/hooks/shared/useCascadingFoldersBlock'
import { useFolderRecentsBlock } from '@/components/lego_blocks/hooks/shared/useFolderRecentsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'

type DestinationState = 'checking' | VaultPathKind | 'error'

function destinationLabel(destinationState: DestinationState): string | null {
  if (destinationState === 'checking') return 'Checking destination status…'
  if (destinationState === 'folder') return 'Using existing folder'
  if (destinationState === 'missing') return 'Folder does not exist yet. It will be created on save.'
  if (destinationState === 'file') return 'Destination points to a file. Choose a folder path.'
  if (destinationState === 'error') return 'Could not verify destination status. Save may still create it.'
  return null
}

/** Where it will go, and whether that folder is there yet. */
function DestinationPreview({ path, label }: { path: string; label: string }) {
  const [destinationState, setDestinationState] = useState<DestinationState>('checking')

  useEffect(() => {
    let cancelled = false
    setDestinationState('checking')
    void getVaultPathKind(path)
      .then(kind => {
        if (!cancelled) setDestinationState(kind)
      })
      .catch(() => {
        if (!cancelled) setDestinationState('error')
      })

    return () => {
      cancelled = true
    }
  }, [path])

  const destinationStateLabel = destinationLabel(destinationState)
  return (
    <div className="space-y-1.5 border-t border-border/40 pt-3">
      <label className="text-label leading-4 text-muted-foreground">{label}</label>
      <p className="text-label leading-4 text-muted-foreground/80 break-all">
        {path}
      </p>
      {destinationStateLabel && (
        <p className="text-caption text-muted-foreground/70 break-all">
          {destinationStateLabel}
        </p>
      )}
    </div>
  )
}

interface CascadingFolderPickerProps {
  defaultPath?: string[]
  /** Given the whole path, folders that are not there yet included. */
  onChange: (path: string) => void
  storageKey?: string
  maxRecents?: number
  previewLabel?: string
}

export default function CascadingFolderPicker({
  defaultPath,
  onChange,
  storageKey = 'ltm-folder-recents',
  maxRecents = 10,
  previewLabel = 'Destination preview',
}: CascadingFolderPickerProps) {
  const recents = useFolderRecentsBlock(storageKey)
  const {
    levels, customSegments, customDraft, setCustomDraft, destinationPath, showGoDeeper,
    handleSelect, handleExpand, handleAppendCustomSegments, hydrateFromSegments,
  } = useCascadingFoldersBlock(defaultPath, onChange)

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {levels.map((level, index) => {
          if (level.options.length === 0) return null

          return (
            <div key={index}>
              <NativeSelectBlock
                controlSize="lg"
                aria-label={index === 0 ? 'Folder' : 'Subfolder'}
                value={level.selected || ''}
                onChange={event => { void handleSelect(index, event.target.value) }}
                className={cn('w-full', !level.selected && 'text-muted-foreground')}
              >
                <option value="" disabled hidden>{index === 0 ? 'Select folder…' : 'Select subfolder…'}</option>
                {level.options.map(option => <option key={option}>{option}</option>)}
              </NativeSelectBlock>
            </div>
          )
        })}

        {showGoDeeper && (
          <Button type="button" variant="outline" size="sm" onClick={() => { void handleExpand() }}>
            <ChevronRight />
            Go deeper
          </Button>
        )}
      </div>

      <div className="space-y-1.5 border-t border-border/40 pt-3">
        <label className="text-label leading-4 text-muted-foreground">Add new folder segment</label>
        <FieldActionBlock
          value={customDraft}
          onChange={setCustomDraft}
          onAction={handleAppendCustomSegments}
          actionLabel="Add"
          placeholder="new-folder or nested/a/b"
          ariaLabel="Add new folder segment"
        />
        {customSegments.length > 0 && (
          <p className="text-caption text-muted-foreground/70">
            Appended: {customSegments.join(' / ')}
          </p>
        )}
      </div>

      {destinationPath && <DestinationPreview path={destinationPath} label={previewLabel} />}

      {recents.length > 0 && (
        <div className="space-y-1.5 border-t border-border/40 pt-3">
          <label className="text-label leading-4 text-muted-foreground">Recent</label>
          <div className="-mx-2 flex flex-col">
            {recents.slice(0, maxRecents).map((segments, index) => (
              <button
                key={index}
                type="button"
                onClick={() => { void hydrateFromSegments(segments) }}
                className={cn('block w-full break-words rounded-control px-2 py-1.5 text-left text-label text-foreground/80 transition-colors hover:bg-muted hover:text-foreground', FOCUS_RING_CLASS_BLOCK)}
              >
                {normalizeSegments(segments).join(' / ')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
