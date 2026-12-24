import { useState } from 'react'
import { Button, DialogBlock, TextFieldBlock } from '@/kit/UIKit'
import type { Laptop } from './laptopsBlock'

/** Asks why, so that the same laptop is not looked at twice. The reason can be left out. */
export default function AsideDialogBlock({ laptop, onClose, onSetAside }: { laptop: Laptop; onClose: () => void; onSetAside: (because: string) => Promise<void> }) {
  const [because, setBecause] = useState(laptop.aside_because)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (saving) return
    setSaving(true)
    await onSetAside(because.trim())
  }
  return (
    <DialogBlock
      title={`Set ${laptop.title} aside`}
      description="It is no longer compared, and you can bring it back."
      onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} busy={saving}>Set aside</Button></>}
    >
      <TextFieldBlock label="Why?" value={because} onChange={setBecause} autoFocus onEnter={() => void submit()} placeholder="Screen too dark" />
    </DialogBlock>
  )
}
