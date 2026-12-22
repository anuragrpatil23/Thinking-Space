import { type Dispatch, type SetStateAction } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

/** Settings ▸ the google_docs_sheets tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsGoogleDocsSectionBlock({
  googleDriveAuthBusy,
  googleDriveConnected,
  googleOauthClientIdInput,
  onConnectGoogleDrive,
  onDisconnectGoogleDrive,
  onSaveGoogleOauthClientId,
  setGoogleOauthClientIdInput,
}: {
  googleDriveAuthBusy: boolean
  googleDriveConnected: boolean
  googleOauthClientIdInput: string
  onConnectGoogleDrive: () => Promise<void>
  onDisconnectGoogleDrive: () => void
  onSaveGoogleOauthClientId: () => void
  setGoogleOauthClientIdInput: Dispatch<SetStateAction<string>>
}) {
  return (
    <>
    <>
      <SettingsGroupBlock
        heading="Drive picker" scope="device"
        footnote={`Status: ${googleDriveConnected ? 'connected' : 'not connected'}`}
      >
        <SettingsRowBlock
          as="label"
          htmlFor="ltm-settings-google-oauth-client-id"
          label="OAuth client ID"
          description="Required only for Connect Google / Pick from Drive."
          control={(
            <InputBlock
              id="ltm-settings-google-oauth-client-id"
              type="text"
              value={googleOauthClientIdInput}
              onChange={(event) => setGoogleOauthClientIdInput(event.target.value)}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              className='w-[280px]'
            />
          )}
        />
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button type="button" variant="outline" onClick={onSaveGoogleOauthClientId}>
          Save Client ID
        </Button>
        <Button
          type="button"
          onClick={() => { void onConnectGoogleDrive() }}
          disabled={googleDriveAuthBusy}
        >
          {googleDriveAuthBusy ? 'Connecting...' : 'Connect Google'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onDisconnectGoogleDrive}
          disabled={googleDriveAuthBusy || !googleDriveConnected}
        >
          Disconnect Google
        </Button>
      </div>
    </>
    </>
  )
}
