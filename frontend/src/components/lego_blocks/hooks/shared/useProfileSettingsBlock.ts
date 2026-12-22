import { useCallback, useEffect, useState } from 'react'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { useAccountFirstNameBlock } from '@/components/lego_blocks/hooks/shared/useShownUserProfileBlock'
import { shownUserProfileBlock, type UserProfilePatchBlock } from '@/services/lego_blocks/units/userProfileBlock'

/** Settings ▸ About you: the name and symbol as typed, and saving any of the profile with an Undo. Read again each time the page opens. */
export function useProfileSettingsBlock() {
  const { profile, saveProfile } = useUserProfileBlock()
  /** What the person has said themselves; empty fields until then, with the account's name only as a hint. */
  const said = shownUserProfileBlock(profile, null)
  const own = { name: said.name ?? '', symbol: said.symbol }
  const shown = shownUserProfileBlock(profile, useAccountFirstNameBlock())
  const [name, setName] = useState(own.name)
  const [symbol, setSymbol] = useState(own.symbol)
  useEffect(() => {
    setName(own.name)
    setSymbol(own.symbol)
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!next) setName(own.name)
    else if (next !== profile.name) void save({ name: next })
  }
  const saveSymbol = () => { if (symbol.trim() !== own.symbol) void save({ symbol: symbol.trim() }) }
  const saveMemories = (memories: string[]) => {
    const next = memories.map(line => line.trim()).filter(Boolean)
    if (JSON.stringify(next) !== JSON.stringify(profile.memories)) void save({ memories: next })
  }
  return { profile, shown, name, setName, saveName, symbol, setSymbol, saveSymbol, saveMemories }
}
