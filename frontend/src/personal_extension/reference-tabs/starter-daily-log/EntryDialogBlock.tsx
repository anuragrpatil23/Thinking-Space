import { useState } from 'react'
import { Button, DateFieldBlock, DialogBlock, FieldRowBlock, NumberFieldBlock, TextFieldBlock, toTabDayBlock } from '@/kit/UIKit'
import { changedValuesBlock, type UseTabLogBlock } from '@/kit/DataKit'
import type { WeightEntry, weightLog } from './weightLogBlock'

/** One entry put right: the only way on a phone, where a table's cells are not written in. */
export default function EntryDialogBlock({ entry, log, onClose }: { entry: WeightEntry; log: UseTabLogBlock<typeof weightLog.columns>; onClose: () => void }) {
  const [day, setDay] = useState(entry.day)
  const [kg, setKg] = useState(entry.kg)
  const [note, setNote] = useState(entry.note)
  const [saving, setSaving] = useState(false)
  const isWhole = kg !== null && day !== null
  const save = async () => {
    if (!isWhole || saving) return
    setSaving(true)
    if (await log.update(entry.id, changedValuesBlock(entry, { day, kg, note: note.trim() }))) onClose()
    else setSaving(false)
  }
  return (
    <DialogBlock
      title="Change entry"
      onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!isWhole} busy={saving} onClick={() => void save()}>Save entry</Button></>}
    >
      <FieldRowBlock>
        <NumberFieldBlock label="Weight" value={kg} onChange={setKg} unit="kg" min={0} step={0.1} />
        <DateFieldBlock label="Day" value={day} onChange={setDay} max={toTabDayBlock()} />
      </FieldRowBlock>
      <TextFieldBlock label="Note" value={note} onChange={setNote} onEnter={() => void save()} />
    </DialogBlock>
  )
}
