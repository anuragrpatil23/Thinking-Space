import { isHiddenInStaticWebBuildBlock } from '@/services/lego_blocks/units/staticWebBuildBlock'
import { type ComponentType } from 'react'

export interface ToolsSubtab {
  id: string
  label: string
  to: string
  icon: ComponentType<{ className?: string }>
  isActive: (pathname: string) => boolean
  visible?: () => boolean
}

// The Tools tab is kept as an empty slot (2026-12-10): every tool that lived
// here was removed, and the owner has a use planned for the space.
export const TOOLS_SUBTABS: readonly ToolsSubtab[] = []

export function getVisibleToolsSubtabs(): ToolsSubtab[] {
  return TOOLS_SUBTABS.filter(tab =>
    !isHiddenInStaticWebBuildBlock(tab.to) && (tab.visible ? tab.visible() : true))
}

export function isToolsShellRoute(pathname: string): boolean {
  return TOOLS_SUBTABS.some(tab => tab.isActive(pathname))
}
