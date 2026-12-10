import { isHiddenInStaticWebBuildBlock } from '@/services/lego_blocks/units/staticWebBuildBlock'
import { type ComponentType } from 'react'
import { KeyRound } from 'lucide-react'

export interface ToolsSubtab {
  id: string
  label: string
  to: string
  icon: ComponentType<{ className?: string }>
  isActive: (pathname: string) => boolean
  visible?: () => boolean
}

// The Tools tab is kept as a slot. Passwords is the one tool left in it,
// because the URL document block links there.
export const TOOLS_SUBTABS: readonly ToolsSubtab[] = [
  {
    id: 'password-manager',
    label: 'Passwords',
    to: '/password-manager',
    icon: KeyRound,
    isActive: (pathname) => pathname === '/password-manager',
  },
]

export function getVisibleToolsSubtabs(): ToolsSubtab[] {
  return TOOLS_SUBTABS.filter(tab =>
    !isHiddenInStaticWebBuildBlock(tab.to) && (tab.visible ? tab.visible() : true))
}

export function isToolsShellRoute(pathname: string): boolean {
  return TOOLS_SUBTABS.some(tab => tab.isActive(pathname))
}
