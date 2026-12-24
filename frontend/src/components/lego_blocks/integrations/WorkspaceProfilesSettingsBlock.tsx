import { spokenColourBlock } from '@/services/lego_blocks/units/spokenColourBlock'
import { useCallback, useEffect, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { FieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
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
            aria-pressed={selected}
            onClick={() => onChange(icon || null)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-reading leading-5 transition-transform ${selected ? 'scale-110 border-foreground bg-accent' : 'border-border hover:scale-105'}`}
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
            aria-label={color ? `Accent ${spokenColourBlock(color)}` : 'No accent'}
            aria-pressed={selected}
            onClick={() => onChange(color || null)}
            className={`h-5 w-5 rounded-full border transition-transform ${selected ? 'scale-125 border-foreground' : 'border-border hover:scale-110'}`}
            style={color ? { backgroundColor: color } : { backgroundImage: 'linear-gradient(135deg, transparent 45%, currentColor 45%, currentColor 55%, transparent 55%)' }}
          />
        )
      })}
    </div>
  )
}

interface ProfileDraftBlock {
  /** null while it is being added. */
  id: string | null
  name: string
  vaultRoot: string | null
  accentColor: string | null
  icon: string | null
}

/**
 * Settings ▸ Thinking Space profiles: like a browser's, each its own folder in its own window. A
 * profile opens to be renamed, recoloured or deleted; the button opens its window.
 */
export function WorkspaceProfilesSettingsBlock() {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const currentProfile = getCurrentWorkspaceProfileBlock()
  const [profiles, setProfiles] = useState<WorkspaceProfileBlock[]>([])
  const [draft, setDraft] = useState<ProfileDraftBlock | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setProfiles(await listWorkspaceProfilesBlock())
    } catch (error) {
      showTabErrorNoticeBlock('Could not read the profiles', error)
    }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const opening = useTabTaskBlock(async (profile: WorkspaceProfileBlock) => {
    try {
      await openWorkspaceProfileWindowBlock(profile.id)
    } catch (error) {
      showTabErrorNoticeBlock(`Could not open ${profile.name}`, error)
    }
  }, { on: profile => ({ key: profile.id, says: 'Opening…' }) })

  if (!isWorkspaceProfilesSupportedBlock()) {
    return (
      <SettingsGroupBlock>
        <SettingsRowBlock label="Profiles open in the desktop app" description="Each one is a window of its own, which this version cannot open." />
      </SettingsGroupBlock>
    )
  }

  const pickFolder = async () => {
    const picked = await window.electronAPI?.selectVaultFolder?.()
    if (picked) setDraft(prev => prev && { ...prev, vaultRoot: picked, name: prev.name.trim() ? prev.name : picked.replace(/\/+$/, '').split('/').pop() ?? '' })
  }

  const save = async () => {
    if (!draft?.name.trim() || (!draft.id && !draft.vaultRoot)) return
    setBusy(true)
    try {
      const name = draft.name.trim()
      if (draft.id) await updateWorkspaceProfileBlock({ id: draft.id, name, accentColor: draft.accentColor, icon: draft.icon })
      else await createWorkspaceProfileBlock({ name, vaultRoot: draft.vaultRoot as string, accentColor: draft.accentColor, icon: draft.icon })
      setDraft(null)
      await refresh()
    } catch (error) {
      showTabErrorNoticeBlock('Could not save the profile', error)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (profile: WorkspaceProfileBlock) => {
    const confirmed = await confirm({
      title: `Delete the “${profile.name}” profile?`,
      description: 'Its folder and notes stay on disk. The profile and the search index made for it are removed.',
      confirmLabel: 'Delete profile',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await deleteWorkspaceProfileBlock(profile.id)
      setDraft(null)
      showTabNoticeBlock({ text: `Deleted the ${profile.name} profile. Its folder was not touched.` })
      await refresh()
    } catch (error) {
      showTabErrorNoticeBlock('Could not delete the profile', error)
    }
  }

  const opened = profiles.find(profile => profile.id === draft?.id)
  return (
    <>
      <SettingsGroupBlock>
        {profiles.map(profile => (
          <SettingsOpenRowBlock
            key={profile.id}
            leading={(
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 bg-background text-body font-semibold"
                style={profile.accentColor ? { borderColor: profile.accentColor, color: profile.accentColor } : undefined}
              >
                <ProfileAvatarIconBlock icon={profile.icon} fallbackText={profile.name.trim().charAt(0).toUpperCase() || '\u2022'} />
              </span>
            )}
            label={profile.name}
            description={profile.vaultRoot ?? 'No folder yet'}
            onOpen={() => setDraft({ id: profile.id, name: profile.name, vaultRoot: profile.vaultRoot, accentColor: profile.accentColor, icon: profile.icon })}
            control={profile.id === currentProfile.id
              ? <span className="shrink-0 text-label text-muted-foreground">This window</span>
              : <Button type="button" variant="outline" busy={profile.id in opening.doing} onClick={() => { void opening.run(profile) }}>Open in new window</Button>}
          />
        ))}
        <SettingsAddRowBlock label="Add profile" onAdd={() => setDraft({ id: null, name: '', vaultRoot: null, accentColor: ACCENT_CHOICES_BLOCK[1], icon: null })} />
      </SettingsGroupBlock>

      {draft && (
        <DialogBlock
          title={draft.id ? 'Profile' : 'Add profile'}
          description={draft.id ? undefined : 'Pick a folder none of your other profiles uses.'}
          width={480}
          busy={busy}
          onClose={() => setDraft(null)}
          onSubmit={() => { void save() }}
          footer={(
            <>
              {opened && !opened.isDefault && <Button type="button" variant="outline" destructive className="mr-auto" onClick={() => { void remove(opened) }}>Delete profile</Button>}
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" disabled={busy || !draft.name.trim() || (!draft.id && !draft.vaultRoot)}>{draft.id ? 'Save' : 'Add profile'}</Button>
            </>
          )}
        >
          <FieldBlock label="Folder">
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-body text-muted-foreground">{draft.vaultRoot ?? 'None picked yet'}</span>
              {!draft.id && <Button type="button" variant="outline" onClick={() => { void pickFolder() }}>{draft.vaultRoot ? 'Change…' : 'Pick a folder…'}</Button>}
            </div>
          </FieldBlock>
          <TextFieldBlock label="Name" value={draft.name} placeholder="Work" onChange={name => setDraft({ ...draft, name })} />
          <FieldBlock label="Colour"><AccentSwatchPickerBlock idPrefix="accent" value={draft.accentColor} onChange={accentColor => setDraft({ ...draft, accentColor })} /></FieldBlock>
          <FieldBlock label="Picture"><IconSwatchPickerBlock idPrefix="icon" value={draft.icon} onChange={icon => setDraft({ ...draft, icon })} fallbackInitial={draft.name.trim().charAt(0)} /></FieldBlock>
        </DialogBlock>
      )}
      {confirmDialog}
    </>
  )
}
