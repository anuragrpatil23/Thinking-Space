import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'

/**
 * What a tab needs to know about the screen it is on. The kit's pieces already
 * adapt; ask only when a tab must choose a different arrangement itself.
 */
export function useTabLayoutBlock(): { isPhone: boolean; isDesktopApp: boolean } {
  const { layout } = useUILayoutBlock()
  return { isPhone: layout.mode === 'phone', isDesktopApp: layout.isElectron }
}
