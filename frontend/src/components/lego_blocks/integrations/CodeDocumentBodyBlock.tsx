import { Suspense, type ComponentPropsWithoutRef } from 'react'

import type { useHoldToEditBlock } from '@/components/lego_blocks/hooks/shared/useHoldToEditBlock'
import { CodeDocumentViewLazyBlock } from '@/components/lego_blocks/integrations/CodeDocumentViewLazyBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'

/** A code file being read: coloured as code, and held to edit it. */
export default function CodeDocumentBodyBlock({ isIosPhone, hold, ...view }: ComponentPropsWithoutRef<typeof CodeDocumentViewLazyBlock> & {
  isIosPhone: boolean
  hold: ReturnType<typeof useHoldToEditBlock>
}) {
  return (
    <div
      className={cn(isIosPhone ? 'px-2 pt-3 pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]' : 'px-4 py-5')}
      onPointerDown={hold.handleViewPointerDown}
      onPointerMove={hold.handleViewPointerMove}
      onPointerUp={hold.clearLongPressTimer}
      onPointerCancel={hold.clearLongPressTimer}
      onPointerLeave={hold.clearLongPressTimer}
    >
      <Suspense fallback={<LoadingStateBlock shape="text" label="Opening the note" />}>
        <CodeDocumentViewLazyBlock {...view} />
      </Suspense>
    </div>
  )
}
