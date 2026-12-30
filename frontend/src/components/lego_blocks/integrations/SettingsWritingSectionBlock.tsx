import { grownSizeBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsStepperBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  NOTE_WIDTH_BLOCK,
  readMarkdownEditorSettingsBlock,
  writeMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { getReadingKeepScreenAwake, setReadingKeepScreenAwake } from '@/services/lego_blocks/units/storageKeyBlock'

// The document font's size steps, as the number field allowed them.
const MIN_FONT_PX = 12
const MAX_FONT_PX = 24

const SAMPLE_FONT_CLASS: Record<MarkdownEditorSettingsBlock['documentFontFamily'], string> = {
  sans: 'font-sans',
  serif: 'font-serif',
  mono: 'font-mono',
}

/** Settings ▸ Reading and writing: the document font, how markdown is drawn, and the screen while reading. None of it changes a file. */
export default function SettingsWritingSectionBlock() {
  const { isPhone } = useTabLayoutBlock()
  const [settings, setSettings] = useState<MarkdownEditorSettingsBlock>(readMarkdownEditorSettingsBlock)
  const [keepAwake, setKeepAwake] = useState(getReadingKeepScreenAwake)
  const update = (patch: Partial<MarkdownEditorSettingsBlock>) => {
    // On top of what is kept now, not of what this window last showed: another window may have changed the rest.
    const next = { ...readMarkdownEditorSettingsBlock(), ...patch }
    setSettings(next)
    writeMarkdownEditorSettingsBlock(next)
  }
  return (
    <>
      <SettingsGroupBlock heading="Document">
        {/* What the two choices below look like, before you go and see them in a note. */}
        <div aria-hidden className={`px-5 py-4 text-foreground ${SAMPLE_FONT_CLASS[settings.documentFontFamily]}`} style={{ fontSize: grownSizeBlock(settings.documentFontSizePx, 'read'), lineHeight: 1.55 }}>
          <p className="font-semibold">A walk before breakfast</p>
          <p className="text-muted-foreground">The light was already up on the ridge, and the path was dry for once.</p>
        </div>
        <SettingsRowBlock
          label="Font"
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Document font family"
              size="md"
              equalWidths
              value={settings.documentFontFamily}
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
          label="Note text size"
          control={<SettingsStepperBlock label="Note text size" unit="px" value={settings.documentFontSizePx} min={MIN_FONT_PX} max={MAX_FONT_PX} onChange={(next) => update({ documentFontSizePx: next })} />}
        />
        {/* A phone's window is never wider than the text. */}
        {!isPhone && (
          <SettingsRowBlock
            label="Note width"
            description="For notes opened in Files. Tables and pictures may be wider than the text."
            control={(
              <WorkspaceSegmentedBlock
                ariaLabel="Note width"
                size="md"
                value={settings.noteInMiddle ? 'middle' : 'none'}
                onChange={(next) => update({ noteInMiddle: next === 'middle' })}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'middle', label: 'In the middle' },
                ]}
              />
            )}
          />
        )}
        {!isPhone && settings.noteInMiddle && (
          <SettingsRowBlock
            label="Widest text"
            control={<SettingsStepperBlock label="Widest text" unit="px" value={settings.noteWidthPx} min={NOTE_WIDTH_BLOCK.min} max={NOTE_WIDTH_BLOCK.max} step={NOTE_WIDTH_BLOCK.step} onChange={(next) => update({ noteWidthPx: next })} />}
          />
        )}
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Writing">
        <SettingsRowBlock
          as="label"
          label="Show formatting as you type"
          description="Bold looks bold. The line you are on shows its markdown."
          control={<Switch checked={settings.livePreviewSyntaxHiding} onCheckedChange={(checked) => update({ livePreviewSyntaxHiding: checked })} aria-label="Show formatting as you type" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Reading">
        {/* One idea, kept as two flags in the store: someone who had only one of them on keeps that until this is touched. */}
        <SettingsRowBlock
          as="label"
          label="Keep my spacing"
          description="Extra spaces and single line breaks show as you typed them."
          control={(
            <Switch
              checked={settings.preserveSpacesInViewMode || settings.preserveNewlinesInViewMode}
              onCheckedChange={(checked) => update({ preserveSpacesInViewMode: checked, preserveNewlinesInViewMode: checked })}
              aria-label="Keep my spacing"
            />
          )}
        />
        <SettingsRowBlock
          as="label"
          label="Keep the screen on"
          description="While a note, a book or an article is open for reading, until 15 minutes without a touch."
          control={(
            <Switch
              checked={keepAwake}
              onCheckedChange={(checked) => {
                setReadingKeepScreenAwake(checked)
                setKeepAwake(checked)
              }}
              aria-label="Keep the screen on"
            />
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}
