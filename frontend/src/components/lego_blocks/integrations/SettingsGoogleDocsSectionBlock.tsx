import { type Dispatch, type SetStateAction } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'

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
      <SettingsSectionHeaderBlock
        title="Google Docs and Sheets"
        description="Opening and editing Docs and Sheets works from the in-app Google view without any setup — sign in once inside a document and that session is reused. The client ID below is only for Pick from Drive."
      />

      <SettingsGroupBlock
        heading="Drive picker"
        footnote={`Status: ${googleDriveConnected ? 'connected' : 'not connected'}`}
      >
        <SettingsRowBlock
          as="label"
          htmlFor="ltm-settings-google-oauth-client-id"
          label="OAuth client ID"
          description="Required only for Connect Google / Pick from Drive."
          control={(
            <input
              id="ltm-settings-google-oauth-client-id"
              type="text"
              value={googleOauthClientIdInput}
              onChange={(event) => setGoogleOauthClientIdInput(event.target.value)}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px]')}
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
