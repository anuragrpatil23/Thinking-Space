import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { ConnectionMarkBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import FolderPickDialogBlock from '@/components/lego_blocks/integrations/FolderPickDialogBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  getVaultWriteAiActivityEnabled,
  getVaultWriteAiRawEnabled,
  isVaultWritePrefsAvailable,
  setVaultWriteAiActivityEnabled,
  setVaultWriteAiRawEnabled,
} from '@/services/lego_blocks/units/vaultWritePrefsBlock'
import {
  getNativeAiSessionRoots,
  setNativeAiSessionRoots,
  type NativeAiSessionRoots,
} from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import {
  DEFAULT_VAULT_SESSION_PREFIXES,
  readVaultSessionPrefixesBlock,
  writeVaultSessionPrefixesBlock,
} from '@/services/lego_blocks/units/aiActivitySourcesBlock'
import { clearAiActivitySnapshot } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'

type ToolBlock = 'claude' | 'codex'
const TOOLS: Array<{ id: ToolBlock; name: string; mark: 'claudeCode' | 'openai' }> = [
  { id: 'claude', name: 'Claude Code', mark: 'claudeCode' },
  { id: 'codex', name: 'Codex', mark: 'openai' },
]

/** Settings ▸ Activity: where sessions are read from, and what of them is written into the folder. */
export default function AiActivitySessionSourcesSettingsBlock() {
  // null: not read yet, or not a device that can read them (the phone and the browser).
  const [roots, setRoots] = useState<NativeAiSessionRoots | null>(null)
  const [tool, setTool] = useState<{ id: ToolBlock; path: string } | null>(null)
  const [prefixes, setPrefixes] = useState<string[]>(() => readVaultSessionPrefixesBlock())
  const [foldersOpen, setFoldersOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let live = true
    void getNativeAiSessionRoots().then(result => { if (live && result) setRoots(result) })
    return () => { live = false }
  }, [])

  const saveRoot = async (id: ToolBlock, value: string | null) => {
    try {
      setRoots(await setNativeAiSessionRoots({ [id]: value }))
      clearAiActivitySnapshot()
      setTool(null)
    } catch (error) {
      showTabErrorNoticeBlock('Could not use that folder', error)
    }
  }
  const savePrefixes = (next: string[]) => {
    setPrefixes(writeVaultSessionPrefixesBlock(next))
    clearAiActivitySnapshot()
  }
  const prefixesAreDefault = prefixes.length === DEFAULT_VAULT_SESSION_PREFIXES.length
    && prefixes.every((prefix, at) => prefix === DEFAULT_VAULT_SESSION_PREFIXES[at])
  const defaultOf = (id: ToolBlock) => (id === 'claude' ? roots?.claudeDefault : roots?.codexDefault) ?? ''

  return (
    <>
      <SettingsGroupBlock heading="Sessions" scope="device">
        {roots && TOOLS.map(({ id, name, mark }) => (
          <SettingsOpenRowBlock
            key={id}
            leading={<ConnectionMarkBlock id={mark} />}
            label={name}
            description={roots[id]}
            value={roots[id] === defaultOf(id) ? undefined : 'Your folder'}
            onOpen={() => setTool({ id, path: roots[id] })}
          />
        ))}
        <SettingsOpenRowBlock
          label="Saved in your folder"
          description={prefixes.length === 0 ? 'None' : prefixes.length === 1 ? prefixes[0] : `${prefixes[0]} and ${prefixes.length - 1} more`}
          onOpen={() => setFoldersOpen(true)}
        />
      </SettingsGroupBlock>

      {isVaultWritePrefsAvailable() && <VaultWritesBlock />}

      {tool && (
        <DialogBlock
          title={TOOLS.find(entry => entry.id === tool.id)?.name ?? ''}
          description="Where it keeps its sessions on this computer."
          onClose={() => setTool(null)}
          onSubmit={() => { void saveRoot(tool.id, tool.path.trim() || null) }}
          footer={(
            <>
              {roots?.[tool.id] !== defaultOf(tool.id) && <Button type="button" size="sm" variant="ghost" className="mr-auto" onClick={() => { void saveRoot(tool.id, null) }}>Use the usual folder</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => setTool(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={tool.path.trim() === roots?.[tool.id]}>Save</Button>
            </>
          )}
        >
          <TextFieldBlock label="Folder" value={tool.path} placeholder={defaultOf(tool.id)} onChange={path => setTool({ ...tool, path })} />
        </DialogBlock>
      )}

      {foldersOpen && !adding && (
        <DialogBlock
          title="Sessions saved in your folder"
          description="Folders of session files the app counts, beside what Claude Code and Codex keep."
          width={520}
          onClose={() => setFoldersOpen(false)}
          footer={(
            <>
              {!prefixesAreDefault && <Button type="button" size="sm" variant="ghost" className="mr-auto" onClick={() => savePrefixes([...DEFAULT_VAULT_SESSION_PREFIXES])}>Use the usual folders</Button>}
              <Button type="button" size="sm" onClick={() => setFoldersOpen(false)}>Done</Button>
            </>
          )}
        >
          <SettingsGroupBlock>
            {prefixes.map(prefix => (
              <SettingsRowBlock key={prefix} inline label={<span className="block break-all">{prefix}</span>} control={<Button type="button" size="sm" variant="ghost" onClick={() => savePrefixes(prefixes.filter(entry => entry !== prefix))}>Remove</Button>} />
            ))}
            <SettingsAddRowBlock label="Add a folder" onAdd={() => setAdding(true)} />
          </SettingsGroupBlock>
        </DialogBlock>
      )}
      {adding && (
        <FolderPickDialogBlock
          title="Add a folder of sessions"
          storageKey="ltm-session-folder-recents"
          confirmLabel="Add folder"
          onClose={() => setAdding(false)}
          onPick={(path) => { savePrefixes([...prefixes.filter(entry => entry !== `${path}/`), `${path}/`]); setAdding(false) }}
        />
      )}
    </>
  )
}

/** What the app writes into this profile's folder from what it reads. */
function VaultWritesBlock() {
  const [screenTime, setScreenTime] = useState<boolean | null>(null)
  const [digests, setDigests] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    void Promise.all([getVaultWriteAiRawEnabled(), getVaultWriteAiActivityEnabled()]).then(([raw, activity]) => {
      if (!live) return
      setScreenTime(raw)
      setDigests(activity)
    })
    return () => { live = false }
  }, [])
  const turn = async (next: boolean, show: (value: boolean) => void, keep: (value: boolean) => Promise<unknown>) => {
    show(next)
    try {
      await keep(next)
    } catch (error) {
      show(!next)
      showTabErrorNoticeBlock('Could not save that', error)
    }
  }
  return (
    <SettingsGroupBlock heading="Keep in your folder" scope="device" footnote="Written to ai-activity in this profile’s folder.">
      <SettingsRowBlock
        as="label"
        label="Screen Time history"
        description="macOS forgets it after 28 days. Needs Full Disk Access."
        control={<Switch checked={screenTime === true} disabled={screenTime === null} onCheckedChange={next => { void turn(next, setScreenTime, setVaultWriteAiRawEnabled) }} aria-label="Screen Time history" />}
      />
      <SettingsRowBlock
        as="label"
        label="Daily summaries"
        description="A page for each project and day, so your other devices have them too."
        control={<Switch checked={digests === true} disabled={digests === null} onCheckedChange={next => { void turn(next, setDigests, setVaultWriteAiActivityEnabled) }} aria-label="Daily summaries" />}
      />
    </SettingsGroupBlock>
  )
}
