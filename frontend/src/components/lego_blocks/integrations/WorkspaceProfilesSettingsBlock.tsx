import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import {
  SETTINGS_CONTROL_CLASS_BLOCK,
  SETTINGS_PANE_WIDTH_BLOCK,
  SettingsGroupBlock,
  SettingsRowBlock,
  SettingsSectionHeaderBlock,
} from '@/components/lego_blocks/units/SettingsGroupBlock'
import { cn } from '@/lib/utils'
import { ProfileAvatarIconBlock } from '@/components/lego_blocks/units/ProfileAvatarIconBlock'
import {
  createWorkspaceProfileBlock,
  deleteWorkspaceProfileBlock,
  getCurrentWorkspaceProfileBlock,
  isWorkspaceProfilesSupportedBlock,
  listWorkspaceProfilesBlock,
  openWorkspaceProfileWindowBlock,
  updateWorkspaceProfileBlock,
  type WorkspaceProfileBlock,
} from '@/services/lego_blocks/units/profileContextBlock'

// Pastel accent palette — soft, papery hues in the Thinking Space register
// (sky, lavender, sage, blush, peach, butter, mist); '' = no accent.
const ACCENT_CHOICES_BLOCK = ['', '#a7c7e7', '#c3b1e1', '#b5c9a8', '#f2b8c6', '#f5c6a5', '#f3e1a9', '#a8dadc']

// Preset avatar glyphs; '' = use the profile name's initial. Stored as emoji
// codepoints, drawn as flat line icons — see ProfileAvatarIconBlock.
const ICON_CHOICES_BLOCK = ['', '\uD83C\uDF33', '\uD83C\uDFE0', '\uD83D\uDCBC', '\uD83D\uDE80', '\uD83D\uDCDA', '\uD83E\uDDE0', '\uD83C\uDFA8', '\u26A1', '\uD83C\uDF0A', '\uD83C\uDF19', '\uD83C\uDF40']

function IconSwatchPickerBlock({
  value,
  onChange,
  idPrefix,
  fallbackInitial,
}: {
  value: string | null
  onChange: (icon: string | null) => void
  idPrefix: string
  fallbackInitial: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ICON_CHOICES_BLOCK.map((icon) => {
        const selected = (value ?? '') === icon
        return (
          <button
            key={`${idPrefix}-${icon || 'initial'}`}
            type="button"
            aria-label={icon ? `Avatar ${icon}` : 'Use name initial'}
            onClick={() => onChange(icon || null)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-sm transition-transform ${selected ? 'scale-110 border-foreground bg-accent' : 'border-border hover:scale-105'}`}
          >
            <ProfileAvatarIconBlock
              icon={icon}
              fallbackText={fallbackInitial ? fallbackInitial.toUpperCase() : 'A'}
            />
          </button>
        )
      })}
    </div>
  )
}

function AccentSwatchPickerBlock({
  value,
  onChange,
  idPrefix,
}: {
  value: string | null
  onChange: (color: string | null) => void
  idPrefix: string
}) {
  return (
    <div className="flex items-center gap-1.5">
      {ACCENT_CHOICES_BLOCK.map((color) => {
        const selected = (value ?? '') === color
        return (
          <button
            key={`${idPrefix}-${color || 'none'}`}
            type="button"
            aria-label={color ? `Accent ${color}` : 'No accent'}
            onClick={() => onChange(color || null)}
            className={`h-5 w-5 rounded-full border transition-transform ${selected ? 'scale-125 border-foreground' : 'border-border hover:scale-110'}`}
            style={color ? { backgroundColor: color } : { backgroundImage: 'linear-gradient(135deg, transparent 45%, currentColor 45%, currentColor 55%, transparent 55%)' }}
          />
        )
      })}
    </div>
  )
}

export function WorkspaceProfilesSettingsBlock() {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const supported = isWorkspaceProfilesSupportedBlock()
  const currentProfile = getCurrentWorkspaceProfileBlock()
  const [profiles, setProfiles] = useState<WorkspaceProfileBlock[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newVaultRoot, setNewVaultRoot] = useState<string | null>(null)
  const [newAccent, setNewAccent] = useState<string | null>(ACCENT_CHOICES_BLOCK[1])
  const [newIcon, setNewIcon] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  const refresh = useCallback(async () => {
    try {
      setProfiles(await listWorkspaceProfilesBlock())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const pickFolder = useCallback(async () => {
    setError(null)
    const picked = await window.electronAPI?.selectVaultFolder?.()
    if (picked) setNewVaultRoot(picked)
  }, [])

  const create = useCallback(async () => {
    setError(null)
    setNotice(null)
    if (!newName.trim()) {
      setError('Give the profile a name.')
      return
    }
    if (!newVaultRoot) {
      setError('Pick a Thinking Space folder for the profile.')
      return
    }
    setCreating(true)
    try {
      await createWorkspaceProfileBlock({ name: newName.trim(), vaultRoot: newVaultRoot, accentColor: newAccent, icon: newIcon })
      setNewName('')
      setNewVaultRoot(null)
      setNewIcon(null)
      setNotice('Profile created. Open it in a new window below.')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setCreating(false)
    }
  }, [newAccent, newIcon, newName, newVaultRoot, refresh])

  const setAccent = useCallback(async (profileId: string, color: string | null) => {
    setError(null)
    try {
      await updateWorkspaceProfileBlock({ id: profileId, accentColor: color })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [refresh])

  const setIcon = useCallback(async (profileId: string, icon: string | null) => {
    setError(null)
    try {
      await updateWorkspaceProfileBlock({ id: profileId, icon })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [refresh])

  // Enter or Esc already ended the rename; the blur that follows must not save again.
  const renameEndedRef = useRef(false)
  const newNameEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const commitRename = useCallback(async (profileId: string) => {
    const name = renameDraft.trim()
    setRenamingId(null)
    if (!name) return
    setError(null)
    try {
      await updateWorkspaceProfileBlock({ id: profileId, name })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [refresh, renameDraft])

  const remove = useCallback(async (profile: WorkspaceProfileBlock) => {
    setError(null)
    setNotice(null)
    const confirmed = await confirm({
      title: `Delete the "${profile.name}" profile?`,
      description: "Its notes stay on disk. Only the profile entry and this app's cached index for it are removed.",
      confirmLabel: 'Delete profile',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await deleteWorkspaceProfileBlock(profile.id)
      setNotice(`Deleted "${profile.name}". The vault folder itself was not touched.`)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [confirm, refresh])

  if (!supported) {
    return (
      <>
        <SettingsSectionHeaderBlock title="Thinking Space Profiles" description="Profiles need the desktop app." />
        <SettingsGroupBlock>
          <SettingsRowBlock label="Not available in this build" description="Workspace profiles open separate windows with their own Thinking Space folder, cache, and web logins. Update to a desktop build that supports them to use this feature." />
        </SettingsGroupBlock>
      </>
    )
  }

  return (
    <>
      {confirmDialog}
      <SettingsSectionHeaderBlock
        title="Thinking Space Profiles"
        description="Like browser profiles: each profile opens its own window on its own Thinking Space folder, with a separate search index, settings, and web logins. The sidebar carries the profile's accent color so windows stay tellable-apart."
      />

      <SettingsGroupBlock heading="Your profiles">
          {profiles.map((profile) => (
            <SettingsRowBlock
              key={profile.id}
              stacked
              className="flex-row flex-wrap items-center gap-3"
            >
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-background text-sm font-semibold"
                style={profile.accentColor ? { borderColor: profile.accentColor, color: profile.accentColor } : undefined}
              >
                <ProfileAvatarIconBlock
                  icon={profile.icon}
                  fallbackText={profile.name.trim().charAt(0).toUpperCase() || '\u2022'}
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  {renamingId === profile.id ? (
                    <div className="flex h-7 w-44 items-center rounded-md border border-input bg-background px-2 text-sm text-foreground focus-within:border-ring">
                      <InlineEditorBlock
                        className="min-w-0 flex-1 overflow-hidden"
                        autoFocus
                        value={renameDraft}
                        onChange={setRenameDraft}
                        onBlur={() => { if (!renameEndedRef.current) { renameEndedRef.current = true; void commitRename(profile.id) } }}
                        onCommit={() => { if (!renameEndedRef.current) { renameEndedRef.current = true; void commitRename(profile.id) } }}
                        onCancel={() => { renameEndedRef.current = true; setRenamingId(null) }}
                        ariaLabel="Profile name"
                        markdown={false}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      title="Rename profile"
                      onClick={() => {
                        renameEndedRef.current = false
                        setRenamingId(profile.id)
                        setRenameDraft(profile.name)
                      }}
                      className="rounded px-1 -mx-1 text-left hover:bg-accent"
                    >
                      {profile.name}
                    </button>
                  )}
                  {profile.id === currentProfile.id && (
                    <span className="ml-2 text-xs text-muted-foreground">(this window)</span>
                  )}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {profile.vaultRoot ?? 'No folder selected yet'}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <AccentSwatchPickerBlock
                    idPrefix={`accent-${profile.id}`}
                    value={profile.accentColor}
                    onChange={(color) => void setAccent(profile.id, color)}
                  />
                  <IconSwatchPickerBlock
                    idPrefix={`icon-${profile.id}`}
                    value={profile.icon}
                    onChange={(icon) => void setIcon(profile.id, icon)}
                    fallbackInitial={profile.name.trim().charAt(0)}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void openWorkspaceProfileWindowBlock(profile.id)}
                >
                  Open Window
                </Button>
                {!profile.isDefault && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void remove(profile)}
                  >
                    Delete
                  </Button>
                )}
              </div>
            </SettingsRowBlock>
          ))}
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="New profile"
        description="Pick a different folder than your other profiles — each profile owns exactly one Thinking Space."
      >
        <SettingsRowBlock
          label="Name"
          control={(
            <div
              onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); newNameEditorRef.current?.focus() } }}
              className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'flex w-56 items-center focus-within:border-ring')}
            >
              <InlineEditorBlock
                ref={newNameEditorRef}
                className="min-w-0 flex-1 overflow-hidden"
                value={newName}
                onChange={setNewName}
                placeholder="Profile name (e.g. Work)"
                ariaLabel="New profile name"
                markdown={false}
              />
            </div>
          )}
        />
        <SettingsRowBlock
          label="Accent"
          control={<AccentSwatchPickerBlock idPrefix="accent-new" value={newAccent} onChange={setNewAccent} />}
        />
        <SettingsRowBlock
          label="Avatar"
          control={(
            <IconSwatchPickerBlock
              idPrefix="icon-new"
              value={newIcon}
              onChange={setNewIcon}
              fallbackInitial={newName.trim().charAt(0)}
            />
          )}
        />
        <SettingsRowBlock
          label="Thinking Space folder"
          description={newVaultRoot ?? 'No folder selected yet'}
          control={(
            <Button type="button" variant="outline" size="sm" onClick={() => void pickFolder()}>
              {newVaultRoot ? 'Change Folder' : 'Pick Folder'}
            </Button>
          )}
        />
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap items-center gap-2')}>
        <Button type="button" size="sm" onClick={() => void create()} disabled={creating}>
          {creating ? 'Creating…' : 'Create Profile'}
        </Button>
      </div>
      {error && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-destructive')}>{error}</p>}
      {notice && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-muted-foreground')}>{notice}</p>}
    </>
  )
}
