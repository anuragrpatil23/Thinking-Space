import { type Dispatch, type SetStateAction } from 'react'
import { FeedAiReaderSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/FeedAiReaderSettingsRowBlock'
import { IgnoredCompaniesSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/IgnoredCompaniesSettingsRowBlock'
import { WebullAccountNamesSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/WebullAccountNamesSettingsRowBlock'
import { SIM_TAB_AVAILABLE } from '@/personal_extension/components/lego_blocks/units/privatePersonalBlock'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { SavedCredentialInputBlock } from '@/components/lego_blocks/units/SavedCredentialInputBlock'
import { LibrarySettingsGroupBlock } from '@/personal_extension/components/lego_blocks/integrations/LibrarySettingsGroupBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

/** Settings ▸ the webull tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsWebullSectionBlock({
  busyAction,
  onClearWebullCredentials,
  onSaveWebullCredentials,
  onSaveWebullSettings,
  onSaveWebullTabPreferences,
  setWebullAppKeyInput,
  setWebullAppSecretInput,
  setWebullExecutionFolderPathInput,
  setWebullTabIconTextInput,
  setWebullTabLabelInput,
  updateWebullSimTabEnabled,
  webullAppKeyHint,
  webullAppKeyInput,
  webullAppSecretInput,
  webullCredentialEditingSupported,
  webullCredentialsConfigured,
  webullExecutionFolderPathInput,
  webullSavedExecutionFolderPath,
  webullSecureStorageAvailable,
  webullSimTabEnabled,
  webullTabIconTextInput,
  webullTabLabelInput,
  webullTabLabelProp,
  webullTabIconTextProp,
}: {
  webullTabLabelProp: string
  webullTabIconTextProp: string
  busyAction: SettingsTabId | null
  onClearWebullCredentials: () => Promise<void>
  onSaveWebullCredentials: () => Promise<void>
  onSaveWebullSettings: () => Promise<void>
  onSaveWebullTabPreferences: () => Promise<void>
  setWebullAppKeyInput: Dispatch<SetStateAction<string>>
  setWebullAppSecretInput: Dispatch<SetStateAction<string>>
  setWebullExecutionFolderPathInput: Dispatch<SetStateAction<string>>
  setWebullTabIconTextInput: Dispatch<SetStateAction<string>>
  setWebullTabLabelInput: Dispatch<SetStateAction<string>>
  updateWebullSimTabEnabled: (next: boolean) => void
  webullAppKeyHint: string | null
  webullAppKeyInput: string
  webullAppSecretInput: string
  webullCredentialEditingSupported: boolean
  webullCredentialsConfigured: boolean
  webullExecutionFolderPathInput: string
  webullSavedExecutionFolderPath: string
  webullSecureStorageAvailable: boolean
  webullSimTabEnabled: boolean
  webullTabIconTextInput: string
  webullTabLabelInput: string
}) {
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Webull"
        description="Your brokerage connection, the library card behind Feed and Value Line, and where F9 keeps its files."
      />

      <SettingsGroupBlock
        heading="Webull API"
        description={
          !webullCredentialEditingSupported
            ? 'Secure credential entry is available only in the desktop app.'
            : !webullSecureStorageAvailable
              ? 'Secure storage is unavailable on this device — credentials cannot be saved safely.'
              : 'Stored encrypted on this Mac, never synced.'
        }
      >
        <SettingsRowBlock
          as="label"
          htmlFor="ltm-settings-webull-webull-app-key"
          label="App key"
          control={(
            <SavedCredentialInputBlock
              id="ltm-settings-webull-webull-app-key"
              saved={webullCredentialsConfigured}
              savedDisplay={webullAppKeyHint}
              value={webullAppKeyInput}
              onValueChange={setWebullAppKeyInput}
              placeholder="Enter app key"
              disabled={!webullCredentialEditingSupported}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px] disabled:cursor-not-allowed disabled:opacity-60')}
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          htmlFor="ltm-settings-webull-webull-app-secret"
          label="App secret"
          control={(
            <SavedCredentialInputBlock
              id="ltm-settings-webull-webull-app-secret"
              secret
              saved={webullCredentialsConfigured}
              value={webullAppSecretInput}
              onValueChange={setWebullAppSecretInput}
              placeholder="Enter app secret"
              disabled={!webullCredentialEditingSupported}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px] disabled:cursor-not-allowed disabled:opacity-60')}
            />
          )}
        />
        <SettingsRowBlock
          label="Status"
          description={webullCredentialsConfigured ? `Connected · key ${webullAppKeyHint ?? 'saved'}` : 'Not connected'}
          control={(
            <>
              <Button
                type="button"
                size="sm"
                className="h-8"
                onClick={() => { void onSaveWebullCredentials() }}
                disabled={busyAction === 'webull' || !webullCredentialEditingSupported || !webullAppKeyInput.trim() || !webullAppSecretInput.trim()}
              >
                {busyAction === 'webull' ? 'Saving…' : 'Save'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => { void onClearWebullCredentials() }}
                disabled={busyAction === 'webull' || !webullCredentialEditingSupported || !webullCredentialsConfigured}
              >
                Clear
              </Button>
            </>
          )}
        />
      </SettingsGroupBlock>

      <LibrarySettingsGroupBlock />

      <SettingsGroupBlock
        heading="Folder"
        description="Vault-relative. Saved when you leave the field."
      >
        <SettingsRowBlock
          as="label"
          label="F9 folder"
          description={<>Everything F9 keeps: positions, company files, <code>gaps/</code>, <code>noticed/</code>, <code>reading/</code> and <code>sim/</code>. Blank turns file sync off.</>}
          control={(
            <SettingsTextInputBlock
              value={webullExecutionFolderPathInput}
              onChange={setWebullExecutionFolderPathInput}
              onBlur={() => { if (webullExecutionFolderPathInput.trim() !== webullSavedExecutionFolderPath) void onSaveWebullSettings() }}
              blurOnCommit
              placeholder="Not set"
              ariaLabel="F9 folder"
              className="w-[280px]"
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Feed">
        <FeedAiReaderSettingsRowBlock />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Tab">
        {/* Sim is private (personal_extension/thinkingspace-personal): no tab to switch on without it */}
        {SIM_TAB_AVAILABLE && (
          <SettingsRowBlock
            as="label"
            label="Sim subtab"
            description="Replays of a company through a market era, beside Study."
            control={(
              <Switch
                checked={webullSimTabEnabled}
                onCheckedChange={updateWebullSimTabEnabled}
                aria-label="Show the Sim subtab"
              />
            )}
          />
        )}
        <SettingsRowBlock
          as="label"
          label="Label"
          description="Shown in the sidebar and tab strip, on every device."
          control={(
            <SettingsTextInputBlock
              value={webullTabLabelInput}
              onChange={setWebullTabLabelInput}
              onBlur={() => { if (webullTabLabelInput !== webullTabLabelProp) void onSaveWebullTabPreferences() }}
              blurOnCommit
              placeholder="Webull"
              ariaLabel="Label"
              className="w-[220px]"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Icon"
          description="Text or emoji (📈, W). Blank uses the Webull crescent."
          control={(
            <SettingsTextInputBlock
              value={webullTabIconTextInput}
              onChange={setWebullTabIconTextInput}
              onBlur={() => { if (webullTabIconTextInput !== webullTabIconTextProp) void onSaveWebullTabPreferences() }}
              blurOnCommit
              placeholder="Default"
              ariaLabel="Icon"
              className="w-[220px]"
            />
          )}
        />
      </SettingsGroupBlock>

      <WebullAccountNamesSettingsRowBlock executionFolderPath={webullSavedExecutionFolderPath} />

      <IgnoredCompaniesSettingsRowBlock executionFolderPath={webullSavedExecutionFolderPath} />
    </>
    </>
  )
}
