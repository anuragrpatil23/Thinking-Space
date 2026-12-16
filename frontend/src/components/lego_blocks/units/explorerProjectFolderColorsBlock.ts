import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import type { ExplorerFolderColorPreferenceBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import { resolveProjectColorOverrideBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'

/**
 * Each project's own folder in the explorer wears the project's colour: the
 * one picked for it (on this device, then on the project), else its automatic
 * colour from the AI Activity palette, and so does every folder inside it.
 * Rules come out shallowest first: in the style sheet the later of two equal
 * selectors wins, so a project nested in another (sfdl/sfbike) keeps its own
 * colour. Roots outside the vault (absolute paths) have no row in the explorer
 * and are skipped.
 */
export function projectFolderColorRulesBlock(
  projects: readonly ProjectBlock[],
  isDark: boolean,
): ExplorerFolderColorPreferenceBlock[] {
  const rules: ExplorerFolderColorPreferenceBlock[] = []
  for (const project of projects) {
    const key = project.key
    if (!key) continue
    const picked = resolveProjectColorOverrideBlock(key) ?? project.color?.trim()
    const color = picked || getProjectColor(key, isDark).stroke
    for (const root of project.roots ?? []) {
      const folderPath = root.trim().replace(/\/+$/, '')
      if (!folderPath || folderPath.startsWith('/')) continue
      rules.push({ id: `project:${key}:${folderPath}`, folderPath, color, includeDescendants: true })
    }
  }
  const depth = (path: string) => path.split('/').length
  return rules.sort((a, b) => depth(a.folderPath) - depth(b.folderPath))
}
