import { useState } from 'react'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'

/**
 * The permanent home of the Claude connection: connect it, or take it back out.
 *
 * Optional since the meters no longer depend on it: without a status line the
 * app asks Claude Code's `/usage` when the card reads, and transcripts supply
 * each session's spend. What connecting adds is a reading after every
 * terminal response, so usage splits more finely between sessions — the copy
 * says that rather than presenting it as setup.
 *
 * The Plan usage section offers Connect while there is nothing to show, and an
 * Undo only until the first reading arrives — after that the section is meters
 * and has no room to say "this changed a setting in another program". This row
 * is where that stays findable for as long as it is true.
 *
 * Renders nothing where the feature cannot exist: off the desktop app, or on a
 * machine without Claude Code.
 */
export default function AiActivityPlanUsageSettingsBlock() {
  const planUsage = useAiPlanUsageBlock()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const claude = planUsage.providers.find(provider => provider.id === 'claude')
  if (!claude?.detected) return null

  const connected = planUsage.statusLineMode === 'ours'
  const run = (action: () => Promise<boolean>): void => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    void action()
      .then(ok => setFailed(!ok))
      .catch(() => setFailed(true))
      .finally(() => setBusy(false))
  }

  const description = failed
    ? "Thinking Space could not change Claude Code's settings file, so nothing was changed."
    : connected
      ? 'Connected. Claude Code now records your limits after every reply in the terminal, so usage is split more precisely between sessions. This is set in ~/.claude/settings.json; disconnecting puts it back as it was, and your limits still show without it.'
      : planUsage.statusLineMode === 'theirs'
        ? 'Optional. Your limits already show in AI activity, read from Claude Code when it opens. Connecting records them after every reply in the terminal too, for a more precise split between sessions. It adds to the status line you already have; what it shows stays exactly as it is.'
        : "Optional. Your limits already show in AI activity, read from Claude Code when it opens. Connecting records them after every reply in the terminal too, for a more precise split between sessions. It adds a status line to Claude Code's settings."

  return (
    <SettingsGroupBlock
      heading="Plan usage"
      description="Session and weekly limits in the AI activity card. Claude and Codex both work without setup."
    >
      <SettingsRowBlock
        label="Claude Code"
        description={description}
        control={(
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            disabled={busy}
            onClick={() => run(connected ? planUsage.disconnectClaude : planUsage.connectClaude)}
          >
            {connected ? 'Disconnect' : 'Connect'}
          </Button>
        )}
      />
    </SettingsGroupBlock>
  )
}
