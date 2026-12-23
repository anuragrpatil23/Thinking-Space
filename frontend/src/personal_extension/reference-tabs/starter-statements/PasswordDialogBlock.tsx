import { useState } from 'react'
import { Button, DialogBlock, FieldBlock, PasswordInputBlock, TextFieldBlock } from '@/components/kit/UIKit'
import { useTabDocumentPasswordsBlock } from '@/components/kit/DocumentKit'
import { TAB, pathOf, type FileRead } from './statementsBlock'

/** A protected file's password: tried on the file, then kept by the desktop app for the next one like it. */
export default function PasswordDialogBlock({ file, onClose, onSaved }: { file: FileRead; onClose: () => void; onSaved: () => void }) {
  const passwords = useTabDocumentPasswordsBlock(TAB)
  const [name, setName] = useState(file.file.replace(/.*#/, '').replace(/\.\w+$/, ''))
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    // A file inside a zip cannot be tried on its own: it is read again right after.
    const isInZip = file.file.includes('#')
    const saved = await passwords.add(name.trim(), value, isInZip ? undefined : { path: pathOf(file) })
    setBusy(false)
    if (saved) onSaved()
  }
  return (
    <DialogBlock
      title="Protected file"
      description={file.file.replace('#', ', ')}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={!busy && (!value || !name.trim())} busy={busy} busyLabel="Trying it…" onClick={() => void save()}>Open</Button>
        </>
      )}
    >
      <FieldBlock label="Password" htmlFor="statement-password" hint="Kept encrypted on this Mac and tried on the next files too. The tab cannot read it back.">
        <PasswordInputBlock id="statement-password" value={value} onChange={event => setValue(event.target.value)} />
      </FieldBlock>
      <TextFieldBlock label="Keep it as" value={name} onChange={setName} />
    </DialogBlock>
  )
}
