import { Info } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'

interface InfoPanelToggleButtonBlockProps {
  active: boolean
  onToggle?: () => void
  disabled?: boolean
  title?: string
  className?: string
}

export default function InfoPanelToggleButtonBlock({
  active,
  onToggle,
  disabled = false,
  title = 'Metadata & YAML',
  className,
}: InfoPanelToggleButtonBlockProps) {
  return (
    <Button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      size="sm"
      variant="ghost"
      square
      on={active}
      className={className}
      title={title}
      aria-label={title || 'Metadata & YAML'}
    >
      <Info />
    </Button>
  )
}
