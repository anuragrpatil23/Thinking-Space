import { useEffect, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { keptHowBlock, thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  clearImportedAiLoginsOrch,
  copyDesktopAiLoginTransferCodeOrch,
  getImportedAiLoginStateOrch,
  importAiLoginTransferCodeOrch,
} from '@/services/orchestrators/aiLoginTransferOrch'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'

const namesOf = (state: Awaited<ReturnType<typeof getImportedAiLoginStateOrch>>) =>
  [state.hasClaudeOauth && 'Claude', state.hasCodexOauth && 'Codex'].filter(Boolean).join(' and ')

/** Settings ▸ Accounts: the Mac's Claude and Codex sign-ins, carried to a phone by a code. The Mac copies it, the phone pastes it. */
export default function AiSignInTransferSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const [brought, setBrought] = useState('')
  const [code, setCode] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { void getImportedAiLoginStateOrch().then(state => setBrought(namesOf(state)), () => undefined) }, [])

  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')

  const copy = async () => {
    setBusy(true)
    try {
      await copyDesktopAiLoginTransferCodeOrch()
      showTabNoticeBlock({ text: 'Code copied. Whoever has it can use your AI sign-ins, so paste it only on your own device.' })
    } catch (error) {
      showTabErrorNoticeBlock('Could not copy a code', error)
    } finally {
      setBusy(false)
    }
  }
  const bring = async () => {
    if (!code?.trim()) return
    try {
      const names = namesOf(await importAiLoginTransferCodeOrch(code.trim()))
      setBrought(names)
      setCode(null)
      showTabNoticeBlock({ text: names ? `Signed in to ${names}.` : 'The code held no sign-ins.' })
      onChanged()
    } catch (error) {
      setRefused(error instanceof Error ? error.message : 'That code could not be read.')
    }
  }
  const removing = useTabTaskBlock(async () => {
    try {
      setBrought(namesOf(await clearImportedAiLoginsOrch()))
      onChanged()
    } catch (error) {
      showTabErrorNoticeBlock('Could not remove the sign-ins', error)
    }
  })

  return (
    <SettingsGroupBlock footnote={`Kept on ${device} only${keptHowBlock() && `, ${keptHowBlock()}`}, never in your Thinking Space folder.`}>
      {isElectron() ? (
        <SettingsRowBlock
          label="Use these AI sign-ins on your phone"
          description="Copy a code here, then paste it there."
          inline
          control={<Button type="button" variant="outline" onClick={() => { void copy() }} busy={busy} busyLabel="Copying…">Copy code</Button>}
        />
      ) : (
        <SettingsRowBlock
          label="Bring AI sign-ins from your Mac"
          description="Copy the code on the Mac first."
          inline
          control={<Button type="button" variant="outline" onClick={() => { setRefused(null); setCode('') }}>Paste code</Button>}
        />
      )}
      {brought && (
        <SettingsRowBlock
          label={`${brought} from another device`}
          find="Bring AI sign-ins from your Mac"
          description="Signed in with a code."
          inline
          control={(
            <Button type="button" variant="outline" busy={removing.busy} onClick={() => { void removing.run() }}>Remove</Button>
          )}
        />
      )}

      {code !== null && (
        <DialogBlock
          title="Bring AI sign-ins from your Mac"
          description="On the Mac: Settings, Accounts, Copy code. Paste it here."
          onClose={() => setCode(null)}
          onSubmit={() => { void bring() }}
          footer={(
            <>
              <Button type="button" variant="outline" onClick={() => setCode(null)}>Cancel</Button>
              <Button type="submit" disabled={!code.trim()}>Sign in</Button>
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
