import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import CascadingFolderPicker from '@/components/lego_blocks/integrations/CascadingFolderPickerBlock'

/** Choose a folder in the Thinking Space by walking to it, for a setting that used to ask for its path. */
export default function FolderPickDialogBlock({ title, description, startAt, storageKey, confirmLabel = 'Choose folder', onPick, onClose }: {
  title: string
  description?: string
  /** The folder it opens on. */
  startAt?: string
  /** Where its recent folders are remembered on this device. */
  storageKey: string
  confirmLabel?: string
  /** Given the path from the top of the Thinking Space, with no slash at either end. */
  onPick: (path: string) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState(startAt ?? '')
  const [defaultPath] = useState(() => startAt?.split('/').filter(Boolean))
  const path = picked.trim().replace(/^\/+|\/+$/g, '')
  return (
    <DialogBlock
      title={title}
      description={description}
      width={520}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" size="sm" disabled={!path} onClick={() => onPick(path)}>{confirmLabel}</Button>
        </>
      )}
    >
      <CascadingFolderPicker defaultPath={defaultPath} storageKey={storageKey} previewLabel="Folder" onChange={change => setPicked(change.destinationPath)} />
    </DialogBlock>
  )
}
