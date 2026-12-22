import { type Dispatch, type SetStateAction } from 'react'
import { cn } from '@/lib/utils'
import { SETTINGS_CONTROL_CLASS_BLOCK, SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { setReadingKeepScreenAwake } from '@/services/lego_blocks/units/storageKeyBlock'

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
  return (
    <>
      <SettingsGroupBlock
        heading="Markdown editor"
        description="How markdown is drawn while you read and write. None of these change the file on disk."
      >
        <SettingsRowBlock
          as="label"
          label="Preserve spaces in view mode"
          description="Keeps repeated and trailing spaces visible."
          control={(
            <Switch
              checked={markdownEditorSettings.preserveSpacesInViewMode}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                preserveSpacesInViewMode: checked,
              })}
              aria-label="Preserve spaces in view mode"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Preserve new lines in view mode"
          description="Renders soft line breaks as visible line breaks."
          control={(
            <Switch
              checked={markdownEditorSettings.preserveNewlinesInViewMode}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                preserveNewlinesInViewMode: checked,
              })}
              aria-label="Preserve new lines in view mode"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Live preview while editing"
          description="Headings, bold, and links render as a document; the line under your cursor shows its raw markdown. Off gives the plain typewriter feel."
          control={(
            <Switch
              checked={markdownEditorSettings.livePreviewSyntaxHiding}
              onCheckedChange={(checked) => updateMarkdownEditorSettings({
                ...markdownEditorSettings,
                livePreviewSyntaxHiding: checked,
              })}
              aria-label="Live preview while editing"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Keep the screen on while reading"
          description="Stops the display dimming while a document is open for reading, even in Low Power Mode. Editing, other screens, and the background all release it immediately."
          control={(
            <Switch
              checked={readingKeepScreenAwake}
              onCheckedChange={(checked) => {
                setReadingKeepScreenAwake(checked)
                setReadingKeepScreenAwakeState(checked)
              }}
              aria-label="Keep the screen on while reading"
            />
          )}
        />
        <SettingsRowBlock
          label="Document font"
          description="Applies to reading and editing alike — Mono recreates the typewriter feel."
          control={(
            <>
              <select
                value={markdownEditorSettings.documentFontFamily}
                onChange={(event) => updateMarkdownEditorSettings({
                  ...markdownEditorSettings,
                  documentFontFamily: event.target.value as MarkdownEditorSettingsBlock['documentFontFamily'],
                })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Document font family"
              >
                <option value="sans">Sans</option>
                <option value="serif">Serif</option>
                <option value="mono">Mono</option>
              </select>
              <input
                type="number"
                min={12}
                max={24}
                value={markdownEditorSettings.documentFontSizePx}
                onChange={(event) => updateMarkdownEditorSettings({
                  ...markdownEditorSettings,
                  documentFontSizePx: Number(event.target.value),
                })}
                className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-16')}
                aria-label="Document font size in pixels"
              />
              <span className="text-label text-muted-foreground">px</span>
            </>
          )}
        />
      </SettingsGroupBlock>

    </>
  )
}
