import { useCallback, useEffect, useState } from 'react'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { type UserProfilePatchBlock } from '@/services/lego_blocks/units/userProfileBlock'

/** Settings ▸ About you: the name and symbol as typed, and saving any of the profile with an Undo. Read again each time the page opens. */
export function useProfileSettingsBlock() {
  const { profile, saveProfile } = useUserProfileBlock()
  const [name, setName] = useState(profile.name)
  const [symbol, setSymbol] = useState(profile.symbol)
  useEffect(() => {
    setName(profile.name)
    setSymbol(profile.symbol)
  }, [profile])

  const save = useCallback(async (patch: UserProfilePatchBlock) => {
    const before = { name: profile.name, symbol: profile.symbol, memories: profile.memories }
    try {
      await saveProfile(patch)
      showTabNoticeBlock({ text: 'Saved.', action: { label: 'Undo', run: async () => { await saveProfile(before) } } })
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
    }
  }, [profile, saveProfile])

  const saveName = () => {
    const next = name.trim()
    // An empty name is not kept; the old one comes back.
    if (!next) setName(profile.name)
    else if (next !== profile.name) void save({ name: next })
  }
  const saveSymbol = () => { if (symbol.trim() !== profile.symbol) void save({ symbol: symbol.trim() }) }
  const saveMemories = (memories: string[]) => {
    const next = memories.map(line => line.trim()).filter(Boolean)
    if (JSON.stringify(next) !== JSON.stringify(profile.memories)) void save({ memories: next })
  }
  return { profile, name, setName, saveName, symbol, setSymbol, saveSymbol, saveMemories }
}
