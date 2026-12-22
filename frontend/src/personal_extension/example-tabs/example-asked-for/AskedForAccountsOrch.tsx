import { useState } from 'react'
import { Button, ConnectionRowBlock, DialogBlock, FieldBlock, PasswordInputBlock, SecretFieldBlock, TextFieldBlock, useTabMailLoginBlock, useTabSecretBlock } from '@/components/kit'
import { GITHUB_KEY, GITHUB_SITE, TAB } from './askedBlock'

/** Kept encrypted by the desktop app; the tab only ever sees that they are there. */
export default function AskedForAccountsOrch() {
  const key = useTabSecretBlock(TAB, GITHUB_KEY, GITHUB_SITE)
  const mail = useTabMailLoginBlock(TAB)
  const [open, setOpen] = useState<'key' | 'mail' | null>(null)
  const [secret, setSecret] = useState('')
  const [address, setAddress] = useState('')
  const [host, setHost] = useState('imap.gmail.com')
  if (!key.available && !mail.available) return null
  const close = () => { setOpen(null); setSecret('') }
  return (
    <>
      <ConnectionRowBlock mark={{ letter: 'G' }} name="GitHub, for Asked for" line={key.saved ? `Key ending ${key.hint}` : 'Only for a private repository'} status={key.saved ? 'saved' : 'not-set'} addLabel="Add key" onOpen={() => setOpen('key')} />
      <ConnectionRowBlock mark={{ letter: 'M' }} name="Mail, for Asked for" line={mail.saved ? mail.address : 'It reads the mail you point it at, and sends nothing'} status={mail.saved ? 'saved' : 'not-set'} addLabel="Sign in" onOpen={() => { setAddress(mail.address); setOpen('mail') }} />
      {open === 'key' && (
        <DialogBlock
          title="GitHub key"
          onClose={close}
          footer={<Button type="button" size="sm" onClick={close}>Done</Button>}
        >
          <SecretFieldBlock label="Key" secret={key} hint="A fine-grained token that can read issues and contents of this one repository." />
        </DialogBlock>
      )}
      {open === 'mail' && (
        <DialogBlock
          title="Mail"
          onClose={close}
          footer={(
            <>
              {mail.saved && <Button type="button" size="sm" variant="ghost" onClick={() => void mail.forget().then(close)}>Sign out</Button>}
              <Button type="button" size="sm" disabled={mail.busy || !address.trim() || !secret} onClick={() => void mail.login(address.trim(), secret, host.trim()).then((ok) => { if (ok) close() })}>{mail.busy ? 'Signing in…' : 'Sign in'}</Button>
            </>
          )}
        >
          <TextFieldBlock label="Address" value={address} onChange={setAddress} />
          <FieldBlock label="App password" htmlFor="asked-for-mail-password" hint="Gmail gives you one under Security, App passwords. Not your usual password.">
            <PasswordInputBlock id="asked-for-mail-password" value={secret} onChange={event => setSecret(event.target.value)} />
          </FieldBlock>
          <TextFieldBlock label="Mail server" value={host} onChange={setHost} />
        </DialogBlock>
      )}
    </>
  )
}
