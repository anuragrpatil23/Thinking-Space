import { useCallback, useEffect, useState } from 'react'
import {
  readCachedUserProfileBlock,
  type UserProfileBlock,
  type UserProfilePatchBlock,
} from '@/services/lego_blocks/units/userProfileBlock'
import {
  readUserProfileOrch,
  updateUserProfileOrch,
} from '@/services/orchestrators/userProfileOrch'

/** Said when the profile was saved, so every place that shows it (Settings' card, the Home greeting) follows at once. */
const USER_PROFILE_SAVED_EVENT_BLOCK = 'ltm:user-profile-saved'

export function useUserProfileBlock() {
  const [profile, setProfile] = useState<UserProfileBlock>(() => readCachedUserProfileBlock())
  const [loading, setLoading] = useState(true)

  const reloadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const next = await readUserProfileOrch()
      setProfile(next)
      return next
    } finally {
      setLoading(false)
    }
  }, [])

  const saveProfile = useCallback(async (patch: UserProfilePatchBlock) => {
    const next = await updateUserProfileOrch(patch)
    setProfile(next)
    window.dispatchEvent(new Event(USER_PROFILE_SAVED_EVENT_BLOCK))
    return next
  }, [])

  useEffect(() => {
    const onSaved = () => setProfile(readCachedUserProfileBlock())
    window.addEventListener(USER_PROFILE_SAVED_EVENT_BLOCK, onSaved)
    return () => window.removeEventListener(USER_PROFILE_SAVED_EVENT_BLOCK, onSaved)
  }, [])

  useEffect(() => {
    void reloadProfile()
  }, [reloadProfile])

  return {
    profile,
    loading,
    reloadProfile,
    saveProfile,
  }
}
