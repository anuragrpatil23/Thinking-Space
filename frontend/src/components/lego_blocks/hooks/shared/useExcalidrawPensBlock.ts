import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import type ExcalidrawPenPaletteBlock from '@/components/lego_blocks/integrations/ExcalidrawPenPaletteBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { isObjectLike, readActiveToolType } from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import { buildExcalidrawHighlighterAppStatePatchBlock } from '@/services/lego_blocks/units/excalidrawHighlighterBlock'
import {
  buildExcalidrawPenDefaultsAppStatePatchBlock,
  FREEHAND_PEN_ID,
  getDefaultExcalidrawPenDefaultsBlock,
  readAllExcalidrawPerPresetSettingsBlock,
  readExcalidrawActivePresetIdBlock,
  writeAllExcalidrawPerPresetSettingsBlock,
  writeExcalidrawActivePresetIdBlock,
  type ExcalidrawPenDefaultsBlock,
} from '@/services/lego_blocks/units/excalidrawPenDefaultsBlock'
import {
  EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH,
  loadExcalidrawHighlighterPresetsOrch,
  matchExcalidrawHighlighterPresetOrch,
  type ExcalidrawHighlighterPresetBlock,
} from '@/services/orchestrators/excalidrawHighlighterOrch'

/** What a pen starts from until its settings are changed here. */
function presetDefaultsBlock(preset: ExcalidrawHighlighterPresetBlock): ExcalidrawPenDefaultsBlock {
  return {
    strokeColor: preset.backgroundColor !== 'transparent' ? preset.backgroundColor : preset.strokeColor,
    strokeWidth: preset.strokeWidth > 0 ? preset.strokeWidth : 2,
    opacity: preset.opacity > 0 ? preset.opacity : 100,
    pressureSensitive: false,
  }
}

/* The pens beside a drawing being edited: the set (the person's own from
   Obsidian, or ours), which one is in the hand, and what was changed about
   each, kept on this device. */
export function useExcalidrawPensBlock({ api, editable, content, filePath }: {
  api: ExcalidrawCanvasApiBlock | null
  editable: boolean
  content: string
  filePath?: string
}): {
  palette: ComponentProps<typeof ExcalidrawPenPaletteBlock>
  /** The canvas changed: another tool or colour may be in the hand. */
  onAppState: (appState: Record<string, unknown>) => void
} {
  const [presets, setPresets] = useState<readonly ExcalidrawHighlighterPresetBlock[]>(EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH)
  const [activeId, setActiveId] = useState<string | null>(null)
  const lastPickedRef = useRef<string | null>(null)
  const [strokeWidth, setStrokeWidth] = useState(2)
  const [settings, setSettings] = useState<Record<string, ExcalidrawPenDefaultsBlock>>(readAllExcalidrawPerPresetSettingsBlock)

  const activeKey = activeId ?? FREEHAND_PEN_ID
  const activeDefaults = useMemo(() => {
    const preset = presets.find((candidate) => candidate.id === activeId)
    return settings[activeKey] ?? (preset ? presetDefaultsBlock(preset) : getDefaultExcalidrawPenDefaultsBlock())
  }, [activeId, activeKey, presets, settings])

  useEffect(() => {
    if (!editable) return
    let cancelled = false
    const take = (found: readonly ExcalidrawHighlighterPresetBlock[]) => {
      if (!cancelled) setPresets(found.length > 0 ? found : EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH)
    }
    loadExcalidrawHighlighterPresetsOrch().then(take, () => take([]))
    return () => { cancelled = true }
  }, [editable])

  const onAppState = useCallback((appState: Record<string, unknown>) => {
    /* The pen that was picked first: another may look the same but for a width it leaves open. */
    const picked = presets.filter((preset) => preset.id === lastPickedRef.current)
    const match = matchExcalidrawHighlighterPresetOrch(appState, [...picked, ...presets])
    if (match && match !== 'custom') {
      lastPickedRef.current = match
      setActiveId(match)
    } else {
      /* A pen with a changed colour matches none, and is still that pen. */
      const drawing = readActiveToolType(appState) === 'freedraw'
      setActiveId((prev) => (drawing ? prev ?? lastPickedRef.current : null))
    }
    setStrokeWidth(typeof appState.currentItemStrokeWidth === 'number' ? appState.currentItemStrokeWidth : 2)
  }, [presets])

  const pick = useCallback((presetId: string) => {
    const preset = presets.find((candidate) => candidate.id === presetId)
    if (!api || !preset) return
    const appState = api.getAppStateBlock()
    const presetPatch = buildExcalidrawHighlighterAppStatePatchBlock(preset, appState)
    const defaultsPatch = buildExcalidrawPenDefaultsAppStatePatchBlock(settings[preset.id] ?? presetDefaultsBlock(preset), {
      currentStrokeOptions: {
        ...(isObjectLike(appState.currentStrokeOptions) ? appState.currentStrokeOptions : {}),
        ...(presetPatch.currentStrokeOptions as Record<string, unknown>),
      },
    })
    api.updateAppStateBlock({ ...presetPatch, ...defaultsPatch })
    setActiveId(preset.id)
    lastPickedRef.current = preset.id
    writeExcalidrawActivePresetIdBlock(preset.id)
    setStrokeWidth(defaultsPatch.currentItemStrokeWidth as number)
  }, [api, presets, settings])

  /* After a new text of the file the canvas is asked again what it holds. */
  useEffect(() => {
    setActiveId(null)
    if (api && editable) onAppState(api.getAppStateBlock())
  }, [api, content, editable, filePath, onAppState])

  /* The pen of last time, once: when the canvas is there and, for a pen of the
     person's own set, when that set is. */
  const restoredRef = useRef(false)
  useEffect(() => {
    if (!editable || !api || restoredRef.current) return
    const saved = readExcalidrawActivePresetIdBlock()
    if (saved && !presets.some((preset) => preset.id === saved)) return
    restoredRef.current = true
    if (saved) pick(saved)
    else api.updateAppStateBlock(buildExcalidrawPenDefaultsAppStatePatchBlock(activeDefaults, api.getAppStateBlock()))
  }, [activeDefaults, api, editable, pick, presets])

  const keep = (next: ExcalidrawPenDefaultsBlock) => {
    const all = { ...settings, [activeKey]: next }
    setSettings(all)
    writeAllExcalidrawPerPresetSettingsBlock(all)
    setStrokeWidth(next.strokeWidth)
  }

  return {
    palette: {
      presets,
      activePresetId: activeId,
      onSelectPreset: pick,
      penDefaults: activeDefaults,
      onPenDefaultsChange: (next) => {
        keep(next)
        api?.updateAppStateBlock(buildExcalidrawPenDefaultsAppStatePatchBlock(next, api.getAppStateBlock()))
      },
      currentStrokeWidth: strokeWidth,
      onStrokeWidthChange: (width) => {
        if (!api) return
        api.updateAppStateBlock({ currentItemStrokeWidth: width })
        keep({ ...(settings[activeKey] ?? getDefaultExcalidrawPenDefaultsBlock()), strokeWidth: width })
      },
      perPresetSettings: settings,
    },
    onAppState,
  }
}
