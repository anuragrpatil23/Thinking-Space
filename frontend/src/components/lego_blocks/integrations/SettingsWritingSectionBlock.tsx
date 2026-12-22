import { type Dispatch, type SetStateAction } from 'react'
import { Minus, Plus } from 'lucide-react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { setReadingKeepScreenAwake } from '@/services/lego_blocks/units/storageKeyBlock'

// The document font's size steps, as the number field allowed them.
const MIN_FONT_PX = 12
const MAX_FONT_PX = 24

/** Settings ▸ Writing and reading: how markdown is drawn, the document font, and the screen while reading. */
export default function SettingsWritingSectionBlock({
  markdownEditorSettings,
  readingKeepScreenAwake,
  setReadingKeepScreenAwakeState,
  updateMarkdownEditorSettings,
}: {
  markdownEditorSettings: MarkdownEditorSettingsBlock
  readingKeepScreenAwake: boolean
  setReadingKeepScreenAwakeState: Dispatch<SetStateAction<boolean>>
  updateMarkdownEditorSettings: (nextSettings: MarkdownEditorSettingsBlock) => void
}) {
  const update = (patch: Partial<MarkdownEditorSettingsBlock>) => updateMarkdownEditorSettings({ ...markdownEditorSettings, ...patch })
  const size = markdownEditorSettings.documentFontSizePx
  const step = (by: number) => update({ documentFontSizePx: Math.min(MAX_FONT_PX, Math.max(MIN_FONT_PX, size + by)) })
  return (
    <>
      <SettingsGroupBlock heading="Document" scope="device">
        <SettingsRowBlock
          label="Font"
          description="For reading and writing alike. Mono gives the typewriter feel."
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Document font family"
              size="md"
              equalWidths
              value={markdownEditorSettings.documentFontFamily}
              onChange={(next) => update({ documentFontFamily: next })}
              options={[
                { value: 'sans', label: 'Sans' },
                { value: 'serif', label: 'Serif' },
                { value: 'mono', label: 'Mono' },
              ]}
            />
          )}
        />
        <SettingsRowBlock
          label="Text size"
          control={(
            <div className="flex items-center gap-1.5">
              <span className="min-w-[3.5rem] text-right text-body tabular-nums text-muted-foreground" aria-live="polite">{size} px</span>
              <Button type="button" size="sm" variant="outline" onClick={() => step(-1)} disabled={size <= MIN_FONT_PX} aria-label="Smaller text"><Minus className="h-3.5 w-3.5" /></Button>
              <Button type="button" size="sm" variant="outline" onClick={() => step(1)} disabled={size >= MAX_FONT_PX} aria-label="Larger text"><Plus className="h-3.5 w-3.5" /></Button>
            </div>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="While you write"
        scope="device"
        footnote="None of these change the file."
      >
        <SettingsRowBlock
          as="label"
          label="Live preview"
          description="Headings, bold and links are drawn as a page; the line you are on shows its markdown. Off gives the plain typewriter feel."
          control={<Switch checked={markdownEditorSettings.livePreviewSyntaxHiding} onCheckedChange={(checked) => update({ livePreviewSyntaxHiding: checked })} aria-label="Live preview" />}
        />
        <SettingsRowBlock
          as="label"
          label="Show every space"
          description="Keeps repeated and trailing spaces visible while reading."
          control={<Switch checked={markdownEditorSettings.preserveSpacesInViewMode} onCheckedChange={(checked) => update({ preserveSpacesInViewMode: checked })} aria-label="Show every space" />}
        />
        <SettingsRowBlock
          as="label"
          label="Show every line break"
          description="A single line break shows as one while reading."
          control={<Switch checked={markdownEditorSettings.preserveNewlinesInViewMode} onCheckedChange={(checked) => update({ preserveNewlinesInViewMode: checked })} aria-label="Show every line break" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="While you read" scope="device">
        <SettingsRowBlock
          as="label"
          label="Keep the screen on"
          description="Only while a document is open for reading, even in Low Power Mode. Editing, other screens and the background let it dim."
          control={(
            <Switch
              checked={readingKeepScreenAwake}
              onCheckedChange={(checked) => {
                setReadingKeepScreenAwake(checked)
                setReadingKeepScreenAwakeState(checked)
              }}
              aria-label="Keep the screen on"
            />
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}
