import { SettingsGroupBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsSetInConnectionsRowBlock } from '@/components/lego_blocks/units/SettingsSetInConnectionsRowBlock'
import { readGoogleDriveAccountEmailOrch, readGoogleDriveAuthOrch } from '@/services/orchestrators/googleDriveAuthOrch'

/**
 * Settings ▸ the google_docs_sheets page. Docs and Sheets need no setup; the Drive
 * sign-in behind Pick from Drive (client ID, Connect) is entered in Connections only.
 */
export default function SettingsGoogleDocsSectionBlock() {
  const connected = Boolean(readGoogleDriveAuthOrch()?.accessToken)
  const email = readGoogleDriveAccountEmailOrch()
  return (
    <SettingsGroupBlock heading="Drive picker" scope="device">
      <SettingsSetInConnectionsRowBlock
        label="Google Drive sign-in"
        description={connected
          ? `Connected${email ? ` as ${email}` : ''}. The client ID and sign-in are in Connections, with your other accounts.`
          : 'Pick from Drive needs a Google sign-in. Set it up in Connections, with your other accounts.'}
      />
    </SettingsGroupBlock>
  )
}
