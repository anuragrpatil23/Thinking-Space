import { useState } from 'react'
import {
  Button, DateFieldBlock, DialogBlock, FieldRowBlock, FormActionsBlock, SidePanelBlock, TextAreaFieldBlock,
  TextFieldBlock, formatTabCountBlock, toTabDayBlock,
} from '@/components/kit/UIKit'
import { readTranscript } from './transcriptBlock'

export interface NewInterview { title: string; who: string; group: string; recorded: string | null; minutes: number | null; body: string }

export function AddInterviewPanelBlock({ nextName, groups, onClose, onAdd }: { nextName: string; groups: string[]; onClose: () => void; onAdd: (values: NewInterview) => Promise<void> }) {
  const [title, setTitle] = useState(nextName)
  const [who, setWho] = useState('')
  const [group, setGroup] = useState('')
  const [recorded, setRecorded] = useState<string | null>(toTabDayBlock())
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const turns = readTranscript(body)
  const last = [...turns].reverse().find(turn => turn.at)?.at.split(':').map(Number) ?? null
  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    const minutes = last ? Math.max(1, Math.round(last.length === 3 ? last[0] * 60 + last[1] : last[0])) : null
    await onAdd({ title: title.trim(), who, group, recorded, minutes, body })
    setBusy(false)
  }
  return (
    <SidePanelBlock panelKey="example-interviews-add" eyebrow="New interview" title="Add an interview" onClose={onClose} onSubmit={() => void submit()} footer={<FormActionsBlock submitLabel="Add interview" onCancel={onClose} busy={busy} />}>
      <TextFieldBlock label="What you call them" value={title} onChange={setTitle} hint="A code, not their name. It is what your chapter and every page will show." />
      <TextFieldBlock label="Who they are" value={who} onChange={setWho} placeholder="Staff nurse, 11 years" />
      <FieldRowBlock>
        <TextFieldBlock label="Group" value={group} onChange={setGroup} placeholder={groups[0] ?? 'Surgical ward'} />
        <DateFieldBlock label="Recorded" value={recorded} onChange={setRecorded} max={toTabDayBlock()} />
      </FieldRowBlock>
      <TextAreaFieldBlock label="Transcript" value={body} onChange={setBody} rows={10} hint={turns.length ? `${formatTabCountBlock(turns.length, 'turn')} found` : 'Paste it as it is, from Otter, Zoom, subtitles or your own typing.'} />
    </SidePanelBlock>
  )
}

export function AddThemeDialogBlock({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string, about: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [about, setAbout] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    await onAdd(title.trim(), about.trim())
    setBusy(false)
  }
  return (
    <DialogBlock
      title="Add a theme"
      onClose={onClose}
      footer={<><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="button" variant="outline" disabled={!title.trim() || busy} onClick={() => void submit()}>Add theme</Button></>}
    >
      <TextFieldBlock label="Name" value={title} onChange={setTitle} autoFocus placeholder="The handover" />
      <TextFieldBlock label="What belongs in it" value={about} onChange={setAbout} onEnter={() => void submit()} placeholder="What gets lost between shifts" />
    </DialogBlock>
  )
}
