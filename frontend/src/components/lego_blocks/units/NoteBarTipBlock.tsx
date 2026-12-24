import type { ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'

/** Title-bar chrome is icon-only, so every control needs a name on hover — and
 *  it is the explorer's tooltip, not the browser's `title=`: native tooltips
 *  wait ~1.5s, render outside the theme, and stack badly over popovers. */
export function NoteBarTipBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
