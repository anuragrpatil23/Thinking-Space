import { useCallback, useEffect, useState, type ComponentProps } from 'react'
import type ExcalidrawPenPaletteBlock from '@/components/lego_blocks/integrations/ExcalidrawPenPaletteBlock'
import {
  EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH,
  loadExcalidrawHighlighterPresetsOrch,
  type ExcalidrawHighlighterPresetBlock,
} from '@/services/orchestrators/excalidrawHighlighterOrch'
import {
  FREEHAND_PEN_ID,
  getDefaultExcalidrawPenDefaultsBlock,
  readAllExcalidrawPerPresetSettingsBlock,
  readExcalidrawActivePresetIdBlock,
  readExcalidrawPenDefaultsBlock,
  writeAllExcalidrawPerPresetSettingsBlock,
  writeExcalidrawActivePresetIdBlock,
  writeExcalidrawPenDefaultsBlock,
  type ExcalidrawPenDefaultsBlock,
} from '@/services/lego_blocks/units/excalidrawPenDefaultsBlock'

/* The pens of the ruled notebook: the same set and settings as a drawing's,
   without a canvas that has to be told (`useExcalidrawPensBlock`). */
export function useNotebookPenBlock(): {
  /** The one in the hand. */
  pen: ExcalidrawPenDefaultsBlock
  palette: ComponentProps<typeof ExcalidrawPenPaletteBlock>
} {
  const [penDefaults, setPenDefaults] = useState<ExcalidrawPenDefaultsBlock>(() => getDefaultExcalidrawPenDefaultsBlock())
  const [presets, setPresets] = useState<readonly ExcalidrawHighlighterPresetBlock[]>(EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH)
  const [activePresetId, setActivePresetId] = useState<string | null>(null)
  const [perPresetSettings, setPerPresetSettings] = useState<Record<string, ExcalidrawPenDefaultsBlock>>({})

  /* Mount-once: load persisted pen settings + Obsidian-shared highlighter
     presets. Failures fall back to built-in defaults silently. */
  useEffect(() => {
    setPenDefaults(readExcalidrawPenDefaultsBlock())
    setActivePresetId(readExcalidrawActivePresetIdBlock())
    setPerPresetSettings(readAllExcalidrawPerPresetSettingsBlock())
    let cancelled = false
    void loadExcalidrawHighlighterPresetsOrch().then((p) => {
      if (!cancelled && p.length > 0) setPresets(p)
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [])

  const keep = useCallback((next: ExcalidrawPenDefaultsBlock) => {
    setPenDefaults(next)
    writeExcalidrawPenDefaultsBlock(next)
    if (activePresetId && activePresetId !== FREEHAND_PEN_ID) {
      setPerPresetSettings((prev) => {
        const merged = { ...prev, [activePresetId]: next }
        writeAllExcalidrawPerPresetSettingsBlock(merged)
        return merged
      })
    }
  }, [activePresetId])

  const pick = useCallback((presetId: string) => {
    setActivePresetId(presetId)
    writeExcalidrawActivePresetIdBlock(presetId)
    const preset = presets.find((p) => p.id === presetId)
    if (!preset) return
    const stored = perPresetSettings[presetId]
    const presetColor = preset.backgroundColor !== 'transparent' ? preset.backgroundColor : preset.strokeColor
    const next: ExcalidrawPenDefaultsBlock = stored ?? {
      strokeColor: presetColor !== 'transparent' ? presetColor : penDefaults.strokeColor,
      strokeWidth: preset.strokeWidth > 0 ? preset.strokeWidth : penDefaults.strokeWidth,
      opacity: preset.opacity,
      pressureSensitive: penDefaults.pressureSensitive,
    }
    setPenDefaults(next)
    writeExcalidrawPenDefaultsBlock(next)
  }, [presets, perPresetSettings, penDefaults])

  return {
    pen: penDefaults,
    palette: {
      presets,
      activePresetId,
      onSelectPreset: pick,
      penDefaults,
      onPenDefaultsChange: keep,
      currentStrokeWidth: penDefaults.strokeWidth,
      onStrokeWidthChange: (strokeWidth) => keep({ ...penDefaults, strokeWidth }),
      perPresetSettings,
    },
  }
}
