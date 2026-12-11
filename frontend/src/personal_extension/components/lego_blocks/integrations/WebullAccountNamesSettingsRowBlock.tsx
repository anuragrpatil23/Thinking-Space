import { useEffect, useRef, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/kit'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SETTINGS_CONTROL_CLASS_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { useWebullAccountNamesBlock } from '@/personal_extension/components/lego_blocks/hooks/useWebullAccountNamesBlock'
import { setWebullAccountNameBlock } from '@/personal_extension/services/lego_blocks/integrations/webullAccountNamesVaultBlock'
import type { WebullAccountNameBlock } from '@/personal_extension/services/lego_blocks/units/webullAccountNamesBlock'
import { cn } from '@/lib/utils'

function AccountNameRowBlock({ account, executionRoot }: { account: WebullAccountNameBlock; executionRoot: string }) {
  const saved = account.custom ? account.name : ''
  const [draft, setDraft] = useState(saved)
  useEffect(() => { setDraft(saved) }, [saved])
  const number = account.accountNumber
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const save = (value: string = draft) => {
    if (!number || value.trim() === saved) return
    void setWebullAccountNameBlock(executionRoot, number, value)
  }
  return (
    <SettingsRowBlock
      label={account.name}
      description={`${number ?? account.accountId ?? ''}${account.custom ? ` · Webull calls it ${account.automaticName}` : ''}`}
      control={(
        <div
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
          className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'flex w-[220px] items-center')}
        >
          <InlineEditorBlock
            ref={editorRef}
            value={draft}
            disabled={!number}
            onChange={setDraft}
            onBlur={save}
            // Enter saves by leaving the box, as before (blur is the one save)
            onCommit={() => { (document.activeElement as HTMLElement | null)?.blur() }}
            placeholder={account.automaticName}
            ariaLabel={`Name for account ${number ?? ''}`}
            markdown={false}
            className="min-w-0 flex-1 overflow-hidden"
          />
        </div>
      )}
    />
  )
}

/**
 * Settings → Webull → Accounts: what each account is called across the app.
 * Blank uses the name from Webull's account type.
 */
export function WebullAccountNamesSettingsRowBlock({ executionFolderPath }: { executionFolderPath: string }) {
  const root = executionFolderPath.trim()
  const { accounts } = useWebullAccountNamesBlock(root || null)
  if (!root) return null
  return (
    <SettingsGroupBlock heading="Accounts" description="What each Webull account is called everywhere in the app. Leave a name blank to use the one from Webull's account type.">
      {accounts.length === 0
        ? <SettingsRowBlock label="No accounts yet" description="They appear after the first Webull sync." />
        : accounts.map(a => <AccountNameRowBlock key={a.accountNumber ?? a.accountId ?? a.name} account={a} executionRoot={root} />)}
    </SettingsGroupBlock>
  )
}
