// The parts that began here are general now and live in
// components/lego_blocks/units/ui/WorkspacePartsBlock.tsx. This file keeps the
// old F9 names for the private folder (thinkingspace-personal), which is a
// separate repository; new code imports the general names. Delete the
// re-exports once that folder has moved over.
export {
  WORKSPACE_CHART_TOOLTIP_LABEL_STYLE_BLOCK as F9_CHART_TOOLTIP_LABEL_STYLE_BLOCK,
  WORKSPACE_CHART_TOOLTIP_STYLE_BLOCK as F9_CHART_TOOLTIP_STYLE_BLOCK,
  WORKSPACE_PANEL_CLASS_BLOCK as F9_PANEL_CLASS_BLOCK,
  WorkspaceFactRowBlock as F9FactRowBlock,
  WorkspacePanelBlock as F9PanelBlock,
  WorkspaceSectionLabelBlock as F9SectionLabelBlock,
  WorkspaceSegmentedBlock as F9SegmentedBlock,
} from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'

// Pastels for the Feed's charts: soft fills, a touch deeper where a line or
// bar edge needs to hold. Values are always in the tooltip and the legend
// names every series, so identity never rests on colour alone.
export const FEED_PASTELS_BLOCK = {
  lavender: { fill: '#C9C6F5', line: '#9F9BE6' },
  mint: { fill: '#B5E3D3', line: '#7CC7AE' },
  peach: { fill: '#F6D2B5', line: '#E7AE84' },
}
