import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import type { ExplorerFolderColorPreferenceBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import { resolveProjectColorOverrideBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { assignProjectHuesBlock, pastelColorBlock } from '@/services/lego_blocks/units/projectHueBlock'

/**
 * Each project's own folder in the explorer wears the pastel of the project's
 * hue, and so does every folder inside it. Hues are resolved across the whole
 * project list exactly as the AI Activity colours are (projectHueBlock), from
 * the list passed in, so the folders do not wait on the registry cache.
 * Rules come out shallowest first: in the style sheet the later of two equal
 * selectors wins, so a project nested in another (sfdl/sfbike) keeps its own
 * colour. Roots outside the vault (absolute paths) have no row in the explorer
 * and are skipped.
 */
export function projectFolderColorRulesBlock(
  projects: readonly ProjectBlock[],
  isDark: boolean,
): ExplorerFolderColorPreferenceBlock[] {
  const keys = projects.map(p => p.key).filter(Boolean)
  const picked: Record<string, string> = {}
  for (const project of projects) {
    const hex = resolveProjectColorOverrideBlock(project.key) ?? project.color?.trim()
    if (project.key && hex) picked[project.key] = hex
  }
  const hues = assignProjectHuesBlock(keys, picked)
  const rules: ExplorerFolderColorPreferenceBlock[] = []
  for (const project of projects) {
    const key = project.key
    const hue = key ? hues.get(key) : undefined
    if (!hue) continue
    const color = pastelColorBlock(hue, isDark)
    for (const root of project.roots ?? []) {
      const folderPath = root.trim().replace(/\/+$/, '')
      if (!folderPath || folderPath.startsWith('/')) continue
      rules.push({ id: `project:${key}:${folderPath}`, folderPath, color, includeDescendants: true })
    }
  }
  const depth = (path: string) => path.split('/').length
  return rules.sort((a, b) => depth(a.folderPath) - depth(b.folderPath))
}
