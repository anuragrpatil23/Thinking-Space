import { useState } from 'react'
import { Button, DialogBlock } from '@/components/kit/UIKit'
import { ConnectionRowBlock, SecretFieldBlock, TabMailAccountRowBlock, useTabSecretBlock } from '@/components/kit/ServiceKit'
import { GITHUB_KEY, GITHUB_SITE, TAB } from './askedBlock'

/** Kept encrypted by the desktop app; the tab only ever sees that they are there. */
export default function AskedForAccountsOrch() {
  const key = useTabSecretBlock(TAB, GITHUB_KEY, GITHUB_SITE)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      {key.available && <ConnectionRowBlock mark={{ letter: 'G' }} name="GitHub, for Asked for" line={key.saved ? `Key ending ${key.hint}` : 'Only for a private repository'} status={key.saved ? 'saved' : 'not-set'} addLabel="Add key" onOpen={() => setOpen(true)} />}
      <TabMailAccountRowBlock tab={TAB} name="Mail, for Asked for" about="It reads the mail you point it at, and sends nothing" />
      {open && (
        <DialogBlock title="GitHub key" onClose={close} footer={<Button type="button" onClick={close}>Done</Button>}>
          <SecretFieldBlock label="Key" secret={key} hint="A fine-grained token that can read issues and contents of this one repository." />
        </DialogBlock>
      )}
    </>
  )
}
