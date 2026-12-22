import { useState } from 'react'
import { Button, DialogBlock, FieldRowBlock, NumberFieldBlock, TextFieldBlock } from '@/components/kit'

// Three short fields that must be answered before a plant exists: a dialog.
export default function AddPlantDialogBlock({
  onClose,
  onAdd,
}: {
  onClose: () => void
  onAdd: (values: { title: string; room: string; every_days: number | null }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [room, setRoom] = useState('')
  const [everyDays, setEveryDays] = useState<number | null>(7)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!title.trim() || saving) return
    setSaving(true)
    await onAdd({ title, room: room.trim(), every_days: everyDays })
    setSaving(false)
  }
  return (
    <DialogBlock
      title="Add a plant"
      description="It gets its own folder in your vault, for its watering days and a care journal."
      onClose={onClose}
      footer={(
        <>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="button" size="sm" disabled={!title.trim() || saving} onClick={() => void submit()}>{saving ? 'Adding…' : 'Add plant'}</Button>
        </>
      )}
    >
      <TextFieldBlock label="Name" value={title} onChange={setTitle} autoFocus onEnter={() => void submit()} placeholder="Boston fern" />
      <FieldRowBlock>
        <TextFieldBlock label="Room" value={room} onChange={setRoom} placeholder="Bathroom" />
        <NumberFieldBlock label="Water every" value={everyDays} onChange={setEveryDays} unit="days" min={1} step={1} />
      </FieldRowBlock>
    </DialogBlock>
  )
}
