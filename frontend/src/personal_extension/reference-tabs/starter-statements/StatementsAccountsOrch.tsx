import { useState } from 'react'
import { Button, DialogBlock, ListGroupBlock, ListRowBlock, formatTabCountBlock } from '@/components/kit/UIKit'
import { useTabDocumentPasswordsBlock } from '@/components/kit/DocumentKit'
import { ConnectionRowBlock, TabMailAccountRowBlock } from '@/components/kit/ServiceKit'
import { TAB } from './statementsBlock'

/** The mail sign-in, and the passwords of protected files: typed at the file, taken away here. */
export default function StatementsAccountsOrch() {
  const { labels, remove } = useTabDocumentPasswordsBlock(TAB)
  const [open, setOpen] = useState(false)
  return (
    <>
      <TabMailAccountRowBlock tab={TAB} name="Mail, for Statements" about="It reads the label you pick, and marks a mail only when you say so" />
      {labels.length > 0 && <ConnectionRowBlock mark={{ letter: 'P' }} name="File passwords, for Statements" line={formatTabCountBlock(labels.length, 'password')} status="saved" onOpen={() => setOpen(true)} />}
      {open && labels.length > 0 && (
        <DialogBlock title="File passwords" onClose={() => setOpen(false)} footer={<Button type="button" onClick={() => setOpen(false)}>Done</Button>}>
          <ListGroupBlock>
            {labels.map(label => <ListRowBlock key={label} title={label} trailing={<Button type="button" variant="outline" onClick={() => void remove(label)}>Remove</Button>} />)}
          </ListGroupBlock>
        </DialogBlock>
      )}
    </>
  )
}
