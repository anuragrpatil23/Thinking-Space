import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { type UserProfileBlock, type UserProfilePatchBlock } from '@/services/lego_blocks/units/userProfileBlock'

/** Settings ▸ Profile: the name, symbol and memories being edited, and saving them. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useProfileSettingsBlock({
  profile,
  reloadProfile,
  saveProfile,
  setError,
  setMessage,
}: {
  profile: UserProfileBlock
  reloadProfile: () => Promise<UserProfileBlock>
  saveProfile: (patch: UserProfilePatchBlock) => Promise<UserProfileBlock>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}) {
  const [profileNameInput, setProfileNameInput] = useState('')
  const [profileSymbolInput, setProfileSymbolInput] = useState('')
  const [profileMemoriesInput, setProfileMemoriesInput] = useState('')
  const profileMemoriesEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  const [profileDirty, setProfileDirty] = useState(false)
  const [busyProfileSave, setBusyProfileSave] = useState(false)
  useEffect(() => {
    setProfileNameInput(profile.name)
    setProfileSymbolInput(profile.symbol)
    setProfileMemoriesInput(profile.memories.join('\n'))
    setProfileDirty(false)
  }, [profile])
  const onSaveProfile = async () => {
    const normalizedName = profileNameInput.trim()
    if (!normalizedName) {
      setError('Profile name cannot be empty.')
      return
    }
    const memories = profileMemoriesInput
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
    const before = { name: profile.name, symbol: profile.symbol, memories: profile.memories }
    setBusyProfileSave(true)
    setError(null)
    setMessage(null)
    try {
      await saveProfile({
        name: normalizedName,
        symbol: profileSymbolInput.trim(),
        memories,
      })
      setProfileDirty(false)
      showTabNoticeBlock({ text: 'Profile saved.', action: { label: 'Undo', run: () => { void saveProfile(before) } } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setBusyProfileSave(false)
    }
  }

  const onReloadProfile = async () => {
    setBusyProfileSave(true)
    setError(null)
    setMessage(null)
    try {
      await reloadProfile()
      setMessage('Profile reloaded from Thinking Space.')
      setProfileDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reload profile')
    } finally {
      setBusyProfileSave(false)
    }
  }

  return { profileNameInput, setProfileNameInput, profileSymbolInput, setProfileSymbolInput, profileMemoriesInput, setProfileMemoriesInput, profileMemoriesEditorRef, profileDirty, setProfileDirty, busyProfileSave, onSaveProfile, onReloadProfile }
}
