import { useEffect, useState } from 'react'
import { shownUserProfileBlock, type UserProfileBlock } from '@/services/lego_blocks/units/userProfileBlock'

let known: string | null = null
let asking: Promise<string | null> | null = null

/** The first name on this Mac's account; null on every other device, where Apple gives apps none. Asked for once. */
export function readAccountFirstNameBlock(): Promise<string | null> {
  asking ??= Promise.resolve(window.electronAPI?.accountFirstNameGet?.() ?? null)
    .catch(() => null)
    .then(name => { known = typeof name === 'string' && name.trim() ? name.trim() : null; return known })
  return asking
}

export function useAccountFirstNameBlock(): string | null {
  const [name, setName] = useState(known)
  useEffect(() => {
    let live = true
    void readAccountFirstNameBlock().then(next => { if (live) setName(next) })
    return () => { live = false }
  }, [])
  return name
}

/** The name and symbol to show: the person's own, else the Mac account's first name, else none. Only shown, never saved. */
export function useShownUserProfileBlock(profile: UserProfileBlock): { name: string | null; symbol: string } {
  return shownUserProfileBlock(profile, useAccountFirstNameBlock())
}
