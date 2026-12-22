import { type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'

/**
 * A row standing where a key, token or sign-in used to be typed: it says where that
 * lives now and opens Settings ▸ Connections, so each secret has one place to enter it.
 */
export function SettingsSetInConnectionsRowBlock({ label, description }: { label: ReactNode; description: ReactNode }) {
  const navigate = useNavigate()
  return (
    <SettingsRowBlock
      label={label}
      description={description}
      control={(
        <Button type="button" size="sm" variant="outline" onClick={() => navigate('/settings?tab=ai_connections')}>
          Open Connections
        </Button>
      )}
    />
  )
}
