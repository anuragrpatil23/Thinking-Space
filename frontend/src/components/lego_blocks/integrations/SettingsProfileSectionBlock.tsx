import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { cn } from '@/lib/utils'
import { InlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { USER_PROFILE_FILE_PATH_BLOCK, deriveUserProfileSymbolBlock } from '@/services/lego_blocks/units/userProfileBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'

/** Settings ▸ the profile tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsProfileSectionBlock({
  busyProfileSave,
  onReloadProfile,
  onSaveProfile,
  profileDirty,
  profileLoading,
  profileMemoriesEditorRef,
  profileMemoriesInput,
  profileNameInput,
  profileSymbolInput,
  setProfileDirty,
  setProfileMemoriesInput,
  setProfileNameInput,
  setProfileSymbolInput,
}: {
  busyProfileSave: boolean
  onReloadProfile: () => Promise<void>
  onSaveProfile: () => Promise<void>
  profileDirty: boolean
  profileLoading: boolean
  profileMemoriesEditorRef: MutableRefObject<InlineEditorBlockHandle | null>
  profileMemoriesInput: string
  profileNameInput: string
  profileSymbolInput: string
  setProfileDirty: Dispatch<SetStateAction<boolean>>
  setProfileMemoriesInput: Dispatch<SetStateAction<string>>
  setProfileNameInput: Dispatch<SetStateAction<string>>
  setProfileSymbolInput: Dispatch<SetStateAction<string>>
}) {
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Profile"
        description={(
          <>
            Stored in your Thinking Space folder at{' '}
            <span className="font-mono">{USER_PROFILE_FILE_PATH_BLOCK}</span>.
          </>
        )}
      />

      <SettingsGroupBlock heading="Identity">
        <SettingsRowBlock
          as="label"
          label="Name"
          control={(
            <SettingsTextInputBlock
              value={profileNameInput}
              onChange={(next) => {
                setProfileNameInput(next)
                setProfileDirty(true)
              }}
              ariaLabel="Name"
              className="w-[240px]"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Profile symbol"
          description="Shown wherever the app needs a compact stand-in for you."
          control={(
            <>
              <SettingsTextInputBlock
                value={profileSymbolInput}
                onChange={(next) => {
                  setProfileSymbolInput(next)
                  setProfileDirty(true)
                }}
                placeholder={deriveUserProfileSymbolBlock(profileNameInput)}
                ariaLabel="Profile symbol"
                className="w-[180px]"
              />
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/25 text-body font-semibold text-foreground">
                {profileSymbolInput.trim() || deriveUserProfileSymbolBlock(profileNameInput)}
              </span>
            </>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="AI memories"
        footnote={profileLoading ? 'Loading profile…' : 'Stored as plain text lines in your profile. AI can append to these later.'}
      >
        <SettingsRowBlock stacked>
          <div
            onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileMemoriesEditorRef.current?.focus() } }}
            className="min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-body text-foreground focus-within:border-ring"
          >
            <InlineEditorBlock
              ref={profileMemoriesEditorRef}
              value={profileMemoriesInput}
              onChange={(next) => {
                setProfileMemoriesInput(next)
                setProfileDirty(true)
              }}
              multiline
              submitOn="mod-enter"
              placeholder="One memory per line."
              ariaLabel="AI memories"
            />
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button
          type="button"
          onClick={onSaveProfile}
          disabled={busyProfileSave || (!profileDirty && !profileLoading)}
        >
          {busyProfileSave ? 'Saving...' : 'Save Profile'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => { void onReloadProfile() }}
          disabled={busyProfileSave}
        >
          Reload from Thinking Space
        </Button>
      </div>
    </>
    </>
  )
}
