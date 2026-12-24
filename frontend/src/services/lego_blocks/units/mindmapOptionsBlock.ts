// What a person can choose about a mind map made from a note, and what it starts with.

export type MindmapGrowthMode = 'radial' | 'right-facing' | 'left-facing' | 'right-left' | 'up-facing' | 'down-facing'
export type MindmapFontScale = 'normal' | 'fibonacci'
export type MindmapArrowType = 'curved' | 'straight' | 'elbow'
export type MindmapFontFamily = 'virgil' | 'helvetica' | 'cascadia' | 'excalidraw'

export interface MindmapBuildOptions {
  includeFullText: boolean
  maxDepth: number
  maxWrapWidth: number
  growthMode: MindmapGrowthMode
  arrowType: MindmapArrowType
  fillSweep: boolean
  centerText: boolean
  multicolorBranches: boolean
  boxNodes: boolean
  roundedCorners: boolean
  fontScale: MindmapFontScale
  fontFamily: MindmapFontFamily
}

export const DEFAULT_MINDMAP_BUILD_OPTIONS: MindmapBuildOptions = {
  includeFullText: true,
  maxDepth: 6,
  maxWrapWidth: 1000,
  growthMode: 'down-facing',
  arrowType: 'elbow',
  fillSweep: false,
  centerText: false,
  multicolorBranches: true,
  boxNodes: true,
  roundedCorners: false,
  fontScale: 'fibonacci',
  fontFamily: 'excalidraw',
}

/** The branches grow up or down, not to the sides. */
export function isMindmapVerticalBlock(mode: MindmapGrowthMode): boolean {
  return mode === 'up-facing' || mode === 'down-facing'
}
