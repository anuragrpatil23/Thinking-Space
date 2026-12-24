import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  isWorkspaceProfilesSupportedBlock,
  listWorkspaceProfilesBlock,
  openWorkspaceProfileWindowBlock,
  type WorkspaceProfileBlock,
} from '@/services/lego_blocks/units/profileContextBlock'
import { useWorkspaceProfileBlock } from '@/components/lego_blocks/hooks/useWorkspaceProfileBlock'
import { useLateBlock } from '@/components/lego_blocks/hooks/shared/useLateBlock'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { ProfileAvatarIconBlock } from '@/components/lego_blocks/units/ProfileAvatarIconBlock'

// Chrome-style profile avatar for the sidebar rail bottom: shows the current
// profile's glyph inside its accent ring; clicking opens a switcher menu
// listing every profile (click → that profile's window) plus a link to
// Settings → Profiles. Falls back to a plain Settings link
// off-desktop.

const AVATAR_FALLBACK_RING_BLOCK = 'var(--edge)'

export function profileAvatarFallbackTextBlock(profile: Pick<WorkspaceProfileBlock, 'name'>): string {
  const initial = profile.name.trim().charAt(0)
  return initial ? initial.toUpperCase() : '•'
}

function ProfileAvatarFaceBlock({
  profile,
  sizeClassName,
  waiting = false,
}: {
  profile: Pick<WorkspaceProfileBlock, 'name' | 'icon' | 'accentColor'>
  sizeClassName: string
  /** A spinner in the glyph's place, inside the same ring. */
  waiting?: boolean
}) {
  return (
    <span
      className={`inline-flex ${sizeClassName} shrink-0 items-center justify-center rounded-full border-2 bg-background text-body font-semibold leading-none`}
      style={{
        borderColor: profile.accentColor ?? AVATAR_FALLBACK_RING_BLOCK,
        color: profile.accentColor ?? 'inherit',
      }}
    >
      {waiting
        ? <SpinnerBlock />
        : <ProfileAvatarIconBlock icon={profile.icon} fallbackText={profileAvatarFallbackTextBlock(profile)} />}
    </span>
  )
}

export function ProfileSwitcherBlock() {
  const currentProfile = useWorkspaceProfileBlock()
  const supported = isWorkspaceProfilesSupportedBlock()
  const [open, setOpen] = useState(false)
  const [profiles, setProfiles] = useState<WorkspaceProfileBlock[]>([])
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const toggleMenu = useCallback(() => {
    setOpen((prev) => {
      if (prev) return false
      void listWorkspaceProfilesBlock().then(setProfiles).catch(() => setProfiles([]))
      return true
    })
  }, [])

  // The menu closes on the press, so the avatar in the rail is what shows the window coming.
  const opening = useTabTaskBlock(async (profile: WorkspaceProfileBlock) => {
    await openWorkspaceProfileWindowBlock(profile.id)
      .catch((cause: unknown) => { showTabErrorNoticeBlock(`${profile.name} could not be opened`, cause) })
  }, { on: profile => ({ key: profile.id, says: 'opening…' }) })
  const openingLate = useLateBlock(opening.busy)

  const switchTo = (profile: WorkspaceProfileBlock) => {
    setOpen(false)
    if (profile.id !== currentProfile.id) void opening.run(profile)
  }

  if (!supported) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            to="/settings?tab=space_profiles"
            aria-label="Profiles"
            className="ltm-motion-fast ltm-rail-item inline-flex h-10 w-full [@media(pointer:coarse)]:h-11 items-center justify-center rounded-lg transition-colors"
          >
            <ProfileAvatarFaceBlock profile={currentProfile} sizeClassName="h-7 w-7" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">Profiles</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            onClick={toggleMenu}
            aria-label={`Profile: ${currentProfile.name}`}
            aria-expanded={open}
            aria-busy={opening.busy || undefined}
            className="ltm-motion-fast ltm-rail-item inline-flex h-10 w-full [@media(pointer:coarse)]:h-11 items-center justify-center rounded-lg transition-transform hover:scale-105"
          >
            <ProfileAvatarFaceBlock profile={currentProfile} sizeClassName="h-7 w-7" waiting={openingLate} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{`Profile: ${currentProfile.name}`}</TooltipContent>
      </Tooltip>

      {open && (
        <PopoverBlock
          anchor={triggerRef}
          onClose={() => setOpen(false)}
          role="menu"
          side="right"
          align="end"
          gap={10}
          width={240}
          layer={80}
          className="rounded-xl p-1.5 text-reading leading-5"
        >
          <p className="px-2 pb-1 pt-1.5 text-caption font-semibold text-muted-foreground">
            Profiles
          </p>
          {profiles.map((profile) => {
            const isCurrent = profile.id === currentProfile.id
            return (
              <button
                key={profile.id}
                type="button"
                role="menuitem"
                onClick={() => switchTo(profile)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent"
              >
                <ProfileAvatarFaceBlock profile={profile} sizeClassName="h-6 w-6" />
                <span className="min-w-0 flex-1 truncate text-body text-foreground">{profile.name}</span>
                {isCurrent ? (
                  <span className="text-micro text-muted-foreground">this window</span>
                ) : opening.doing[profile.id] ? (
                  <span className="text-micro text-muted-foreground">{opening.doing[profile.id]}</span>
                ) : profile.openWindowCount > 0 ? (
                  <span className="text-micro text-muted-foreground">open</span>
                ) : null}
              </button>
            )
          })}
          <div className="my-1 h-px bg-border" />
          <Link
            to="/settings?tab=space_profiles"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-2 py-1.5 text-body text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Manage Profiles…
          </Link>
        </PopoverBlock>
      )}
    </>
  )
}
