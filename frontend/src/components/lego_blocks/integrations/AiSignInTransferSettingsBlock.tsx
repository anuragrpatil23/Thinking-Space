import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  clearImportedAiLoginsOrch,
  generateDesktopAiLoginTransferCodeOrch,
  getImportedAiLoginStateOrch,
  importAiLoginTransferCodeOrch,
} from '@/services/orchestrators/aiLoginTransferOrch'
import { isElectron } from '@/services/orchestrators/runtimeOrch'

const namesOf = (state: ReturnType<typeof getImportedAiLoginStateOrch>) =>
  [state.hasClaudeOauth && 'Claude', state.hasCodexOauth && 'Codex'].filter(Boolean).join(' and ')

/** Settings ▸ Accounts: the Mac's Claude and Codex sign-ins, carried to a phone by a code. The Mac copies it, the phone pastes it. */
export default function AiSignInTransferSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const [brought, setBrought] = useState(() => namesOf(getImportedAiLoginStateOrch()))
  const [code, setCode] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')

  const copy = async () => {
    setBusy(true)
    try {
      await navigator.clipboard.writeText(await generateDesktopAiLoginTransferCodeOrch())
      showTabNoticeBlock({ text: 'Code copied. Whoever has it can use your AI sign-ins, so paste it only on your own device.' })
    } catch (error) {
      showTabErrorNoticeBlock('Could not copy a code', error)
    } finally {
      setBusy(false)
    }
  }
  const bring = () => {
    if (!code?.trim()) return
    try {
      const names = namesOf(importAiLoginTransferCodeOrch(code.trim()))
      setBrought(names)
      setCode(null)
      showTabNoticeBlock({ text: names ? `Signed in to ${names}.` : 'The code held no sign-ins.' })
      onChanged()
    } catch (error) {
      setRefused(error instanceof Error ? error.message : 'That code could not be read.')
    }
  }

  return (
    <SettingsGroupBlock footnote={`Kept on ${device} only, never in your Thinking Space folder.`}>
      {isElectron() ? (
        <SettingsRowBlock
          label="Use these AI sign-ins on your phone"
          description="Copy a code here, then paste it there."
          inline
          control={<Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void copy() }}>{busy ? 'Copying…' : 'Copy code'}</Button>}
        />
      ) : (
        <SettingsRowBlock
          label="Bring AI sign-ins from your Mac"
          description="Copy the code on the Mac first."
          inline
          control={<Button type="button" size="sm" variant="outline" onClick={() => { setRefused(null); setCode('') }}>Paste code</Button>}
        />
      )}
      {brought && (
        <SettingsRowBlock
          label={`${brought} from another device`}
          find="Bring AI sign-ins from your Mac"
          description="Signed in with a code."
          inline
          control={(
            <Button type="button" size="sm" variant="outline" onClick={() => { setBrought(namesOf(clearImportedAiLoginsOrch())); onChanged() }}>Remove</Button>
          )}
        />
      )}

      {code !== null && (
        <DialogBlock
          title="Bring AI sign-ins from your Mac"
          description="On the Mac: Settings, Accounts, Copy code. Paste it here."
          onClose={() => setCode(null)}
          onSubmit={bring}
          footer={(
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => setCode(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!code.trim()}>Sign in</Button>
            </>
          )}
        >
          <TextAreaFieldBlock label="Code" value={code} onChange={(next: string) => { setCode(next); setRefused(null) }} rows={4} />
          {refused && <p className="text-label text-destructive">{refused}</p>}
        </DialogBlock>
      )}
    </SettingsGroupBlock>
  )
}
