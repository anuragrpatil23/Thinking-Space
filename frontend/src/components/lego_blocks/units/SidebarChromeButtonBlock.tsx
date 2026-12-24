import { Eye, EyeOff, PanelLeft, PanelLeftClose } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import type { SidebarChromeBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'

export interface SidebarChromeButtonLabels {
  show: string
  hide: string
}

export interface SidebarChromeButtonBlockProps {
  block: SidebarChromeBlock<any>
  collapsed: boolean
  toggleLabels: SidebarChromeButtonLabels
  /** Keyboard shortcut shown in the toggle's tooltip, e.g. "⌘\". */
  toggleShortcutHint?: string
  headerVisible?: boolean
  showHeaderToggle?: boolean
  headerToggleLabels?: SidebarChromeButtonLabels
  /** Keyboard shortcut shown in the header toggle's tooltip, e.g. "⇧⌘\\". */
  headerToggleShortcutHint?: string
  variant?: 'default' | 'soft'
  wrap?: boolean
}

// The panel's own surface, so it reads as part of the sidebar below it (styles/shell.css).
const BASE_BUTTON_CLASS = 'ltm-sidebar-chrome-toggle'

const VARIANT_CLASSES: Record<NonNullable<SidebarChromeButtonBlockProps['variant']>, string> = {
  default: 'border border-border/60 bg-background/85',
  soft: 'border border-border/50 bg-background/75 hover:bg-background/90',
}

export default function SidebarChromeButtonBlock({
  block,
  collapsed,
  toggleLabels,
  toggleShortcutHint,
  headerVisible,
  showHeaderToggle,
  headerToggleLabels,
  headerToggleShortcutHint,
  variant = 'default',
  wrap = true,
}: SidebarChromeButtonBlockProps) {
  const toggleLabel = collapsed ? toggleLabels.show : toggleLabels.hide
  const showHeaderBtn = Boolean(headerToggleLabels && showHeaderToggle)
  const headerLabel = headerToggleLabels
    ? (headerVisible ? headerToggleLabels.hide : headerToggleLabels.show)
    : ''
  const variantClass = VARIANT_CLASSES[variant]
  const variantClassHeader = VARIANT_CLASSES.default

  const buttons = (
    <>
      <Button
        type="button"
        square
        onClick={block.dispatchToggle}
        className={cn(BASE_BUTTON_CLASS, variantClass)}
        aria-label={toggleLabel}
        title={toggleShortcutHint ? `${toggleLabel} (${toggleShortcutHint})` : toggleLabel}
      >
        {collapsed ? <PanelLeft /> : <PanelLeftClose />}
      </Button>
      {showHeaderBtn && (
        <Button
          type="button"
          square
          onClick={block.dispatchToggleHeader}
          className={cn(BASE_BUTTON_CLASS, variantClassHeader)}
          aria-label={headerLabel}
          title={headerToggleShortcutHint ? `${headerLabel} (${headerToggleShortcutHint})` : headerLabel}
        >
          {headerVisible ? <EyeOff /> : <Eye />}
        </Button>
      )}
    </>
  )

  if (!wrap) return buttons
  return <div className="inline-flex items-center gap-2">{buttons}</div>
}
