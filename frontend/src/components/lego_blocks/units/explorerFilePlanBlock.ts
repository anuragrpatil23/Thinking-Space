// The order a folder's files are drawn in: its `_map.md`'s, or the disk's.
import { FOLDER_MAP_FILENAME, type FolderMapInfo } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

export interface ExplorerFileInPlanBlock {
  kind: 'file'
  name: string
  unmapped?: boolean
  pinned?: boolean
  index?: number
}
export type ExplorerFilePlanRowBlock = { kind: 'header'; title: string; key: string } | ExplorerFileInPlanBlock

/** Section headers, mapped files and unmapped files, one after another. Without a map it is the files as they
 *  come, numbered from `numberFrom` unless that is null. */
export function explorerFilePlanBlock(visibleFiles: string[], map: FolderMapInfo | undefined, numberFrom: number | null): ExplorerFilePlanRowBlock[] {
  const plan: ExplorerFilePlanRowBlock[] = []
  const visibleFileSet = new Set(visibleFiles)
  if (map) {
    // Pin _map.md at the top with a distinct visual (rule from spec: "pinning is
    // probably better than hiding — hiding things creates mystery").
    if (visibleFileSet.has(FOLDER_MAP_FILENAME)) {
      plan.push({ kind: 'file', name: FOLDER_MAP_FILENAME, pinned: true })
    }
    // Numbering restarts at 1 under each section heading.
    for (const section of map.sections) {
      const rendered = section.entries.filter(
        e => !e.missing && !e.duplicate && visibleFileSet.has(e.file),
      )
      if (rendered.length === 0) continue
      if (section.title) plan.push({ kind: 'header', title: section.title, key: `sec-${section.title}` })
      rendered.forEach((entry, idx) => {
        plan.push({
          kind: 'file',
          name: entry.file,
          index: idx + 1,
        })
      })
    }
    const unmappedVisible = map.unmapped.filter(
      f => visibleFileSet.has(f) && f !== FOLDER_MAP_FILENAME,
    )
    if (unmappedVisible.length > 0) {
      plan.push({ kind: 'header', title: 'Unmapped', key: 'sec-unmapped' })
      for (const f of unmappedVisible) plan.push({ kind: 'file', name: f, unmapped: true })
    }
  } else {
    visibleFiles.forEach((name, i) => {
      plan.push({ kind: 'file', name, index: numberFrom === null ? undefined : numberFrom + i })
    })
  }
  return plan
}
