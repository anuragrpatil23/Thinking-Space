import type { ReactNode } from 'react'
import { SidePanelBlock } from '@/components/lego_blocks/units/ui/SidePanelBlock'

/** SidePanelBlock with `wide`, under its older name. New code uses SidePanelBlock. */
export function WorkspaceWidePanelBlock({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  return <SidePanelBlock wide panelKey="workspace" title={title} description={subtitle} onClose={onClose}>{children}</SidePanelBlock>
}
