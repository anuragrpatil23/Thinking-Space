import type { ReactNode } from 'react'
import { X } from 'lucide-react'

import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

/** Note settings on a phone. Not a popover: the native bottom chrome and the
 *  keyboard both claim that edge (docs/contracts/IOS-NATIVE-CHROME.md). */
export default function NoteSettingsSheetBlock({ bottomPadPx, onClose, children }: {
  bottomPadPx: number
  onClose: () => void
  children: ReactNode
}) {
  return (
    <>
      <div
        className="ltm-scrim fixed inset-0 z-40"
        onClick={onClose}
      />
      <div
        // 85vh, not 75: at 75 the roomier sections below would have started
        // scrolling a sheet that has only six rows in it, which reads as the
        // panel being cut off rather than as a scroll region (2026-08-01).
        // 28px top radius, not 16: iOS sheets present with a corner large
        // enough to read as a card lifting off the screen, and at 16 against a
        // full-width sheet it just looked like a slightly soft edge.
        className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-auto rounded-t-[28px] border-t border-border bg-background shadow-2xl"
        style={{ paddingBottom: `${bottomPadPx}px` }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/60 bg-background px-4 py-3">
          <span className="text-reading leading-5 font-medium">Note settings</span>
          <IconButtonBlock size="sm" icon={X} label="Close note settings" onClick={onClose} />
        </div>
        {children}
      </div>
    </>
  )
}
