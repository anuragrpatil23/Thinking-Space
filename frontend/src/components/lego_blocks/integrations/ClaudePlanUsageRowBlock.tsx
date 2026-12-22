import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'

/**
 * In Claude Code's sheet on Accounts: have it note your limits after every reply, or stop.
 *
 * Optional: the limits show in Activity without it. It changes ~/.claude/settings.json, another
 * program's file, so the row says so and stays for as long as that is true. Renders nothing off
 * the desktop app, or without Claude Code.
 */
export default function ClaudePlanUsageRowBlock() {
  const planUsage = useAiPlanUsageBlock()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!planUsage.providers.find(provider => provider.id === 'claude')?.detected) return null

  const connected = planUsage.statusLineMode === 'ours'
  const run = async (action: () => Promise<boolean>) => {
    setBusy(true)
    setFailed(false)
    try {
      setFailed(!(await action()))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const description = failed
    ? 'Claude Code’s settings file could not be changed. Nothing was changed.'
    : connected
      ? 'On, in ~/.claude/settings.json. Turning it off puts that file back as it was.'
      : planUsage.statusLineMode === 'theirs'
        ? 'Splits usage more exactly between sessions. Adds to your status line, which stays as it is.'
        : 'Splits usage more exactly between sessions. Adds a status line to Claude Code’s settings.'

  return (
    <div className="overflow-hidden rounded-panel border border-border/60">
      <SettingsRowBlock
        label="Note your limits after every reply"
        description={description}
        control={(
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { void run(connected ? planUsage.disconnectClaude : planUsage.connectClaude) }}>
            {connected ? 'Disconnect' : 'Connect'}
          </Button>
        )}
      />
    </div>
  )
}
