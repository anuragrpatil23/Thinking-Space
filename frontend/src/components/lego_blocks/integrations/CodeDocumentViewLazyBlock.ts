import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'

/** CodeDocumentViewBlock, loaded only when a code file is opened: it brings CodeMirror. */
export const CodeDocumentViewLazyBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/CodeDocumentViewBlock'))
