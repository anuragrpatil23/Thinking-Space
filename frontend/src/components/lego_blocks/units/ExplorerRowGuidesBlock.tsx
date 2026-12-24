// The lines beside the explorer's rows that show what lies in what.
import type { CSSProperties } from 'react'
import { guideDepthsBlock } from '@/services/lego_blocks/units/explorerGuidesBlock'

const guideLeft = (level: number) => `${15 + level * 14}px`

/** The compact view: one vertical guide per ancestor level. `basePath` is the row's containing
 *  folder (files) or the row's own path (folders); either way its first `count` prefixes are the
 *  ancestor folders to draw. `activeFolder`'s own guide reads as the active one. */
export function ExplorerIndentGuidesBlock({ count, basePath, activeFolder }: { count: number; basePath: string; activeFolder: string | null }) {
  if (count <= 0) return null
  const segments = basePath ? basePath.split('/') : []
  return (
    <span aria-hidden="true">
      {Array.from({ length: count }, (_, level) => {
        const ancestor = segments.slice(0, level + 1).join('/')
        return (
          <span
            key={level}
            className="ltm-explorer-guide-line"
            data-active={ancestor && ancestor === activeFolder ? 'true' : undefined}
            style={{ left: guideLeft(level) }}
          />
        )
      })}
    </span>
  )
}

/** While a folder is being picked: a guide for each folder in `guided` this row lies in.
 *  The picked folder's own guide has no line above it to carry on from (`startsAt` its level). */
export function ExplorerPickingGuidesBlock({ guided, rowPath, startsAt }: { guided: readonly string[]; rowPath: string; startsAt: number | null }) {
  return (
    <>
      {guideDepthsBlock(guided, rowPath).map(level => (
        <span
          key={level}
          aria-hidden="true"
          className="ltm-explorer-picking-guide"
          data-start={level === startsAt ? 'true' : undefined}
          style={{ left: guideLeft(level) }}
        />
      ))}
    </>
  )
}

/** One line down the way to the folder picked, an L per step: drawn by the
 *  lower folder, up past the rows between. */
export function ExplorerRouteHookBlock({ folderPath, pickedFolder, depth, rowsAbove, goesOn }: {
  folderPath: string
  pickedFolder: string | null
  depth: number
  /** The rows between this one and the folder it lies in. */
  rowsAbove: number
  /** The rows inside this folder are drawn, so the way can go on there. */
  goesOn: boolean
}) {
  const isPicked = pickedFolder === folderPath
  if (depth <= 0 || !(isPicked || pickedFolder?.startsWith(`${folderPath}/`))) return null
  return (
    <span
      aria-hidden="true"
      className="ltm-explorer-route-hook"
      data-first={depth === 1 ? 'true' : undefined}
      data-last={!goesOn || isPicked ? 'true' : undefined}
      style={{ left: guideLeft(depth - 1), '--rows': rowsAbove + 1 } as CSSProperties}
    />
  )
}
