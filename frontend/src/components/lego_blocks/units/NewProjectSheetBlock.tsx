import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { PROJECTS_NOT_WRITTEN_BLOCK, addProjectBlock } from '@/services/lego_blocks/integrations/projectsStorageBlock'
import { suggestProjectKeyBlock } from '@/services/lego_blocks/units/projectBlock'

/** The name of a new project and what it is for. It stays on the page while closed (`open`), so that what was typed is there again. */
export default function NewProjectSheetBlock({ open, onClose, onAdded }: {
  open: boolean
  onClose: () => void
  onAdded: (uuid: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [newMission, setNewMission] = useState('')
  const close = () => { setError(null); onClose() }

  const onAdd = async () => {
    const name = newName.trim()
    if (!name) {
      setError('Give it a name.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const added = await addProjectBlock({
        name,
        mission: newMission,
        key: suggestProjectKeyBlock(name),
      })
      if (!added) {
        setError(PROJECTS_NOT_WRITTEN_BLOCK)
        return
      }
      setNewName('')
      setNewMission('')
      onAdded(added.uuid)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add project.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null
  return (
    <DialogBlock
      title="New project"
      description="Next, you give it the folders you work in, so its sessions find it."
      busy={busy}
      onClose={close}
      onSubmit={() => { void onAdd() }}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={!busy && !newName.trim()} busy={busy}>Add project</Button>
        </>
      )}
    >
      <TextFieldBlock label="Name" value={newName} onChange={setNewName} autoFocus error={error ?? undefined} />
      <TextAreaFieldBlock label="What it is for" value={newMission} onChange={setNewMission} rows={2} placeholder="You can leave this for later." />
    </DialogBlock>
  )
}
