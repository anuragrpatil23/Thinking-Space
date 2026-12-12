import {
  EXCALIDRAW_HIGHLIGHTER_PRESETS_BLOCK,
  parseObsidianHighlighterPresetsJsonBlock,
  matchExcalidrawHighlighterPresetBlock,
  type ExcalidrawHighlighterPresetBlock,
} from '@/services/lego_blocks/units/excalidrawHighlighterBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

export type { ExcalidrawHighlighterPresetBlock }

export const EXCALIDRAW_HIGHLIGHTER_PRESETS_ORCH = EXCALIDRAW_HIGHLIGHTER_PRESETS_BLOCK
export const DEFAULT_OBSIDIAN_EXCALIDRAW_PLUGIN_SETTINGS_PATH_ORCH = '.obsidian/plugins/obsidian-excalidraw-plugin/data.json'

export interface LoadExcalidrawHighlighterPresetsInputOrch {
  fs?: VaultFS
  pluginSettingsPath?: string
}

export function matchExcalidrawHighlighterPresetOrch(
  appState: Record<string, unknown> | null | undefined,
  presets: readonly ExcalidrawHighlighterPresetBlock[] = EXCALIDRAW_HIGHLIGHTER_PRESETS_BLOCK,
): string | null {
  return matchExcalidrawHighlighterPresetBlock(appState, presets)
}

export async function loadExcalidrawHighlighterPresetsOrch(
  input: LoadExcalidrawHighlighterPresetsInputOrch = {},
): Promise<readonly ExcalidrawHighlighterPresetBlock[]> {
  const fs = input.fs ?? getVaultFS()
  const settingsPath = input.pluginSettingsPath ?? DEFAULT_OBSIDIAN_EXCALIDRAW_PLUGIN_SETTINGS_PATH_ORCH
  try {
    const raw = await fs.read(settingsPath)
    const parsed = parseObsidianHighlighterPresetsJsonBlock(raw)
    if (parsed.length > 0) return parsed
  } catch {
    // Fallback to built-in presets when plugin settings file is unavailable.
  }
  return EXCALIDRAW_HIGHLIGHTER_PRESETS_BLOCK
}
