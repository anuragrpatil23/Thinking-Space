import { useState } from 'react'
import { useTabMailLoginBlock } from '@/components/lego_blocks/hooks/useTabMailLoginBlock'
import { ConnectionRowBlock } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { FieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { PasswordInputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

/**
 * A tab's mail in Settings, Accounts: its row, and the sheet where the person signs in and out.
 * Nothing on a device that cannot reach mail. The password goes to the desktop app and is not
 * read back.
 */
export function TabMailAccountRowBlock({ tab, name, about }: {
  tab: string
  /** "Mail, for Asked for" */
  name: string
  /** What the tab does with the mail, while nobody is signed in: "It reads the mail you point it at, and sends nothing". */
  about: string
}) {
  const mail = useTabMailLoginBlock(tab)
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [address, setAddress] = useState('')
  const [host, setHost] = useState('imap.gmail.com')
  if (!mail.available) return null
  const close = () => { setOpen(false); setPassword('') }
  return (
    <>
      <ConnectionRowBlock mark={{ letter: 'M' }} name={name} line={mail.saved ? mail.address : about} status={mail.saved ? 'saved' : 'not-set'} addLabel="Sign in" onOpen={() => { setAddress(mail.address); setHost(mail.host || 'imap.gmail.com'); setOpen(true) }} />
      {open && (
        <DialogBlock
          title="Mail"
          onClose={close}
          footer={(
            <>
              {mail.saved && <Button type="button" variant="outline" onClick={() => void mail.forget().then(close)}>Sign out</Button>}
              <Button type="button" disabled={!mail.busy && (!address.trim() || !password)} onClick={() => void mail.login(address.trim(), password, host.trim()).then((ok) => { if (ok) close() })} busy={mail.busy} busyLabel="Signing in…">Sign in</Button>
            </>
          )}
        >
          <TextFieldBlock label="Address" value={address} onChange={setAddress} />
          <FieldBlock label="App password" htmlFor={`${tab}-mail-password`} hint="Gmail gives you one under Security, App passwords. Not your usual password.">
            <PasswordInputBlock id={`${tab}-mail-password`} value={password} onChange={event => setPassword(event.target.value)} />
          </FieldBlock>
          <TextFieldBlock label="Mail server" value={host} onChange={setHost} />
        </DialogBlock>
      )}
    </>
  )
}
