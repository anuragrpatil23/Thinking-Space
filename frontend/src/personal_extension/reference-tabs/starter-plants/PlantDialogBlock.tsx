import { useState } from 'react'
import { Button, DialogBlock, FieldRowBlock, NumberFieldBlock, TextFieldBlock } from '@/kit/UIKit'
import type { Plant } from './plantsBlock'

export interface PlantValues { title: string; room: string; every_days: number | null }

// Three short fields: a dialog, the same one to add a plant and to change it.
export default function PlantDialogBlock({ plant, onClose, onSave }: { plant: Plant | null; onClose: () => void; onSave: (values: PlantValues) => Promise<void> }) {
  const [title, setTitle] = useState(plant?.title ?? '')
  const [room, setRoom] = useState(plant?.room ?? '')
  const [every, setEvery] = useState<number | null>(plant ? plant.every_days : 7)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!title.trim() || saving) return
    setSaving(true)
    await onSave({ title: title.trim(), room: room.trim(), every_days: every })
    setSaving(false)
  }
  return (
    <DialogBlock
      title={plant ? `Change ${plant.title}` : 'Add a plant'}
      description={plant ? undefined : 'It gets its own folder in your vault. You can give it a photo next.'}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!saving && !title.trim()} onClick={() => void submit()} busy={saving}>{plant ? 'Save changes' : 'Add plant'}</Button>
        </>
      )}
    >
      <TextFieldBlock label="Name" value={title} onChange={setTitle} autoFocus onEnter={() => void submit()} placeholder="Boston fern" />
      <FieldRowBlock>
        <TextFieldBlock label="Room" value={room} onChange={setRoom} placeholder="Bathroom" />
        <NumberFieldBlock label="Water every" value={every} onChange={setEvery} unit="days" min={1} step={1} />
      </FieldRowBlock>
    </DialogBlock>
  )
}
