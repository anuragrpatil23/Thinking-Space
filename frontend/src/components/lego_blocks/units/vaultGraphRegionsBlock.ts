// The vault graph's neighbourhoods: which folders make one, and what each project's name may stand at.
import { graphFolderLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { regionGroupOf } from '@/services/lego_blocks/units/vaultGraphForcesBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

// ── Cluster regions: soft glow + name for the big folder neighborhoods ──
// A project of REGION_MIN_MEMBERS notes is named once, at one of its clusters —
// naming every folder would bury the map in noise. Only clusters that earn it
// glow: as many notes themselves, and among the REGION_MAX_COUNT largest.
// Glows draw under the nodes (pre-render pass); labels fade
// as you zoom in and node labels take over, and both recede under hover
// focus / lens emphasis so they never compete with active inspection.
export const REGION_MIN_MEMBERS = 5
export const REGION_MAX_COUNT = 14
/** How many of a project's clusters are tried for its name, the largest first. */
const NAME_SPOTS_MAX = 6

export interface ClusterRegionDef {
  key: string
  label: string
  members: VaultGraphNode[]
  /** Dominant project among members — tints the glow with the legend color. */
  project: string
}

/** Per-frame resolved geometry of a drawn region (visible members only). */
export interface ClusterRegionFrame {
  key: string
  cx: number
  cy: number
  r: number
  /** The dots' own edges, or the glow's edge where a stray note lies beyond it. */
  left: number
  right: number
  top: number
  bottom: number
  count: number
  label: string
  project: string
}

/** Pick the neighborhoods worth marking (project top-level folders, see
 *  regionGroupOf). Labels pair project with folder — "sfdl / thoughts",
 *  "sfai / AI Synthesis" — so templated folders read against the project they
 *  belong to; a note-in-project-root cluster is labeled by the project alone. */
export function buildClusterRegionDefs(nodes: VaultGraphNode[]): ClusterRegionDef[] {
  const byRegion = new Map<string, { key: string; members: VaultGraphNode[]; folder: string }>()
  for (const node of nodes) {
    const { key, folder } = regionGroupOf(node)
    if (!key) continue // loose root files are not a neighborhood
    const region = byRegion.get(key)
    if (region) region.members.push(node)
    else byRegion.set(key, { key, members: [node], folder })
  }
  const picked = [...byRegion.values()]
    .sort((a, b) => b.members.length - a.members.length)

  const regions = picked.map(({ key, members, folder }) => {
    const projectCounts = new Map<string, number>()
    for (const m of members) projectCounts.set(m.project, (projectCounts.get(m.project) ?? 0) + 1)
    let project = members[0].project
    let bestCount = 0
    for (const [p, count] of projectCounts) {
      if (count > bestCount) {
        project = p
        bestCount = count
      }
    }
    // Pair project with folder ("sfdl / thoughts"); drop the folder when it just
    // restates the project (a project whose canonical name is its own folder,
    // e.g. kai-workspace/F9 → "F9") so the label never reads "F9 / F9".
    const projectLabel = graphFolderLabelBlock(project)
    const label =
      folder && folder.toLowerCase() !== projectLabel.toLowerCase()
        ? `${projectLabel} / ${folder}`
        : projectLabel
    return { key, label, members, project }
  })
  const notes = new Map<string, number>()
  for (const { project, members } of regions) notes.set(project, (notes.get(project) ?? 0) + members.length)
  return regions.filter(({ project }) => (notes.get(project) ?? 0) >= REGION_MIN_MEMBERS)
}

/** Where a name can stand at one cluster. */
export const spotOfRegionBlock = ({ left, right, top, bottom }: ClusterRegionFrame) => ({ left, right, top, bottom })

/** Each project once, the one with the most notes in view first, with its largest clusters to stand at. */
export function projectNamesBlock(regions: ClusterRegionFrame[]) {
  const byProject = new Map<string, { name: string; notes: number; regions: ClusterRegionFrame[] }>()
  for (const region of regions) {
    const entry = byProject.get(region.project) ?? { name: graphFolderLabelBlock(region.project), notes: 0, regions: [] }
    entry.notes += region.count
    entry.regions.push(region)
    byProject.set(region.project, entry)
  }
  return [...byProject.values()]
    .sort((a, b) => b.notes - a.notes)
    .map(({ name, regions: own }) => ({ name, spots: own.sort((a, b) => b.count - a.count).slice(0, NAME_SPOTS_MAX).map(spotOfRegionBlock) }))
}
