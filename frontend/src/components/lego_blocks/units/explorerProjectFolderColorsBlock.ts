import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'
import type { ExplorerFolderColorPreferenceBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import { resolveProjectColorOverrideBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'

/**
 * A project's colour as a folder wears it: same hue, softened. The palette is
 * made for thin chart lines and small dots; filling a whole folder with it
 * looks neon. Two limits in OKLCH: a cap on how strong the colour is, and a
 * band for how light, so deep purples lift and bright greens settle. One
 * lightness for every hue was tried and looked dull: it turned yellow khaki.
 */
export function folderPastelBlock(color: string): string {
  return `oklch(from ${color} clamp(0.74, l, 0.83) min(c, 0.12) h)`
}

/**
 * Each project's own folder in the explorer wears the project's colour: the
 * one picked for it (on this device, then on the project), else its automatic
 * colour from the AI Activity palette, softened for a fill, and so does every folder inside it.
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
      rules.push({ id: `project:${key}:${folderPath}`, folderPath, color: folderPastelBlock(color), includeDescendants: true })
    }
  }
  const depth = (path: string) => path.split('/').length
  return rules.sort((a, b) => depth(a.folderPath) - depth(b.folderPath))
}
