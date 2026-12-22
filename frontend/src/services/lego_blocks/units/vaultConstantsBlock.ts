// Shared constants mirroring the Python backend's vault conventions.
import excludedDirsList from '../../../../electron/src/config/vaultExcludedDirs.json'

export const EXCLUDED_DIRS = new Set(excludedDirsList)

/**
 * The top folders that only hold projects: one with a project directly inside
 * it (`work/garden` makes `work` a container), unless it is a project itself.
 * Their children are the sections a person thinks in. Read from the projects
 * the person set up, so no folder name is special to the app.
 */
export function projectContainerFoldersBlock(vaultRelativeRoots: string[]): Set<string> {
  const segments = vaultRelativeRoots.filter(root => root && !root.startsWith('/')).map(root => root.split('/'))
  const projects = new Set(segments.filter(parts => parts.length === 1).map(parts => parts[0]))
  return new Set(segments.filter(parts => parts.length === 2 && !projects.has(parts[0])).map(parts => parts[0]))
}

/**
 * The section a vault-relative path belongs to: its top folder, or the folder
 * below that when the top one is a container. A file at the root is "Other".
 */
export function extractSection(relPath: string, containers: ReadonlySet<string>): string {
  const parts = relPath.split('/')
  if (parts.length < 2) return 'Other'
  if (containers.has(parts[0]) && parts.length > 2) return parts[1]
  return parts[0]
}
