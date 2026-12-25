import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'

/**
 * What a page is painted with. On the iPhone and the upright iPad a page runs up to the clock, whose strip is the
 * app's own ground: every page takes that one there, else a white page began under a grey strip. In a frame of its
 * own (the Mac, the iPad on its side) it is what the page asks for.
 */
export function usePageGroundBlock<Own extends string>(own: Own): Own | 'bg-background' {
  const { layout } = useUILayoutBlock()
  return layout.surface === 'capacitor-ios' && layout.mode !== 'desktop' ? 'bg-background' : own
}
