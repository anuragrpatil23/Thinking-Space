import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsFoldRowBlock, SettingsOpenRowBlock, SettingsPageLinkBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import AiActivityDaysSettingsBlock from '@/components/lego_blocks/integrations/AiActivityDaysSettingsBlock'
import AiActivitySessionSourcesSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySessionSourcesSettingsBlock'
import FolderPickDialogBlock from '@/components/lego_blocks/integrations/FolderPickDialogBlock'
import { writeFileActivityIgnoredPaths } from '@/services/orchestrators/fileActivityOrch'
import { readFileActivityIgnoredPaths } from '@/services/lego_blocks/integrations/fileActivityBlock'
import { setFileActivityIgnoredPathsOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { readAiActivitySpawnPatternsBlock, writeAiActivitySpawnPatternsBlock } from '@/services/lego_blocks/units/aiActivitySpawnPatternsBlock'
import { clearAiActivitySnapshot } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'

const countOf = (count: number, one: string, many: string) => count === 0 ? 'None' : `${count} ${count === 1 ? one : many}`

/** Settings ▸ Activity: how the days look, where sessions come from, what is kept, and the rare exceptions folded at the end. */
export default function SettingsAiActivitySectionBlock() {
  const [ignored, setIgnored] = useState<string[]>(() => readFileActivityIgnoredPaths())
  const [ignoredOpen, setIgnoredOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [openings, setOpenings] = useState(() => readAiActivitySpawnPatternsBlock())
  const [openingsDraft, setOpeningsDraft] = useState<string | null>(null)

  const saveIgnored = async (next: string[]) => {
    const before = ignored
    setIgnored(next)
    writeFileActivityIgnoredPaths(next)
    try {
      // In the vault too, so every device leaves out the same files.
      await setFileActivityIgnoredPathsOrch(next)
    } catch (error) {
      setIgnored(before)
      writeFileActivityIgnoredPaths(before)
      showTabErrorNoticeBlock('Could not save the files left out', error)
    }
  }
  const saveOpenings = (lines: string[]) => {
    // Only files whose verdict flips are re-parsed on the next load; dropping
    // the in-memory snapshot is what makes that load happen now.
    setOpenings(writeAiActivitySpawnPatternsBlock(lines))
    clearAiActivitySnapshot()
  }

  return (
    <>
      <AiActivityDaysSettingsBlock />
      <AiActivitySessionSourcesSettingsBlock />

      <SettingsGroupBlock>
        <SettingsFoldRowBlock label="More" description="Files left out, older agent sessions">
          <SettingsOpenRowBlock label="Files left out of activity" value={countOf(ignored.length, 'folder', 'folders')} onOpen={() => setIgnoredOpen(true)} />
          <SettingsOpenRowBlock label="Count as an agent’s" value={countOf(openings.length, 'opening line', 'opening lines')} onOpen={() => setOpeningsDraft(openings.join('\n'))} />
        </SettingsFoldRowBlock>
      </SettingsGroupBlock>

      {!isSettingsTabHiddenBlock('ai') && <SettingsPageLinkBlock to="ai">Titles and summaries by AI are on the AI page.</SettingsPageLinkBlock>}

      {ignoredOpen && !adding && (
        <DialogBlock
          title="Files left out of activity"
          description="Files you edit in these places are not counted. AI sessions are not affected."
          width={520}
          onClose={() => setIgnoredOpen(false)}
          footer={<Button type="button" onClick={() => setIgnoredOpen(false)}>Done</Button>}
        >
          <SettingsGroupBlock>
            {ignored.map(path => (
              <SettingsRowBlock key={path} inline label={<span className="block break-all">{path}</span>} control={<Button type="button" variant="outline" destructive onClick={() => { void saveIgnored(ignored.filter(entry => entry !== path)) }}>Remove</Button>} />
            ))}
            <SettingsAddRowBlock label="Leave out a folder" onAdd={() => setAdding(true)} />
          </SettingsGroupBlock>
        </DialogBlock>
      )}
      {adding && (
        <FolderPickDialogBlock
          title="Leave out a folder"
          storageKey="ltm-ignored-folder-recents"
          confirmLabel="Leave out"
          onClose={() => setAdding(false)}
          onPick={(path) => { if (!ignored.includes(path)) void saveIgnored([...ignored, path]); setAdding(false) }}
        />
      )}

      {openingsDraft !== null && (
        <DialogBlock
          title="Count as an agent’s"
          description="Sessions started by another session say so in their first line, and are counted as an agent’s time. For older ones that did not, write how their first message begins, one per line."
          width={520}
          onClose={() => setOpeningsDraft(null)}
          footer={(
            <>
              <Button type="button" variant="outline" onClick={() => setOpeningsDraft(null)}>Cancel</Button>
              <Button
                type="button"
                onClick={() => {
                  const before = openings
                  saveOpenings(openingsDraft.split('\n'))
                  setOpeningsDraft(null)
                  showTabNoticeBlock({ text: 'Saved.', action: { label: 'Undo', run: () => saveOpenings(before) } })
                }}
              >
                Save
              </Button>
            </>
          )}
        >
          <TextAreaFieldBlock label="First words" value={openingsDraft} autoFocus rows={4} placeholder={'Read the brief at\nRead your brief at'} onChange={setOpeningsDraft} />
        </DialogBlock>
      )}
    </>
  )
}
