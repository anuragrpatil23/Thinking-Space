// How the app reaches each AI: the local server, the Claude Code CLI, and the API
// keys. One quiet row each (its mark, one line, a status, an arrow); the row opens
// the connection's sheet, where its key is typed, tested, replaced or removed.
// Save tries a key with one small request and keeps it only if that worked; until
// then the old one stays. The keys are held outside this page (aiCredentialsOrch):
// it is told which are saved and their last four characters. The ones not set up are
// folded under "Add an AI", so the list shows what is in use.

import { useCallback, useEffect, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { useAiConnectionsBlock, type AiConnectionsBlock as Connections } from '@/components/lego_blocks/hooks/shared/useAiConnectionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ConnectionRowBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { AzureSheetBlock, ClaudeApiSheetBlock, ClaudeCodeSheetBlock, LocalModelSheetBlock, OpenAiSheetBlock } from '@/components/lego_blocks/integrations/AiConnectionSheetsBlock'
import { SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { localModelPlaceBlock } from '@/components/lego_blocks/integrations/LocalModelSettingsBlock'
import { shortAiModelNameBlock, spokenAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import { readAiKeysStateOrch, retryMovingAiKeysOrch, type AiKeysStateOrch } from '@/services/orchestrators/aiCredentialsOrch'

type ConnectionIdBlock = 'local' | 'claude-cli' | 'claude-api' | 'openai' | 'azure'

/** "Key ending …7Qa2", or just that there is one when it is too short to show a part of. */
const keyLineBlock = (hint: string) => (hint ? `Key ending …${hint}` : 'Key saved')

const UNMOVED_NAMES: Record<AiKeysStateOrch['unmoved']['ids'][number], string> = {
  claude: 'Claude API', openai: 'OpenAI', azure: 'Azure OpenAI', local: 'Local model', claudeSignIn: 'the Claude sign-in', codexSignIn: 'the Codex sign-in',
}

interface AiConnectionsPropsBlock {
  snapshot: DiagnosticsSnapshot | null
  refreshing: boolean
  onRefresh: () => void
  /** A connection changed: re-read providers and status */
  onChanged: () => Promise<void> | void
}

/** Draws nothing until the keys' holder has said what is saved, so "Not set up" never flashes over a saved key. */
export default function AiConnectionsBlock(props: AiConnectionsPropsBlock) {
  const [state, setState] = useState<AiKeysStateOrch | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const reread = useCallback(async () => {
    try {
      setState(await readAiKeysStateOrch())
      setFailed(null)
    } catch (error) {
      setFailed(error instanceof Error ? error.message : 'The saved keys could not be read.')
    }
  }, [])
  useEffect(() => { void reread() }, [reread])
  const again = useTabTaskBlock(reread)
  if (failed) {
    return <SettingsRowBlock label="The saved AI keys could not be read" description={failed} inline control={<Button type="button" variant="outline" busy={again.busy} onClick={() => { void again.run() }}>Try again</Button>} />
  }
  return state && <AiConnectionRowsBlock {...props} state={state} reread={reread} />
}

/**
 * One entry per AI; the ones with nothing saved wait under "Add an AI". Claude Code is the
 * Mac's own sign-in, so it is listed only there, and only once it has been looked for.
 */
function connectionRowsOf({ keys, local, localModel, statuses }: Connections, cli: DiagnosticsSnapshot['providers'][number] | null) {
  return [
    ...(isElectron() && cli ? [{
      id: 'claude-cli' as const,
      mark: 'claudeCode' as const,
      name: 'Claude Code',
      set: cli.available || cli.configured,
      line: cli.available ? `Signed in with your plan${cli.defaultModel ? ` · ${shortAiModelNameBlock(cli.defaultModel)}` : ''}` : (cli.reason ?? 'Uses the Claude Code signed in on this Mac.'),
      status: (cli.available ? 'connected' : cli.configured ? 'not-answering' : 'not-set') as Status,
      add: 'Set up',
    }] : []),
    {
      id: 'local' as const,
      mark: 'server' as const,
      name: 'Local model',
      set: keys.local.saved,
      line: keys.local.saved
        ? [localModel && spokenAiModelNameBlock(localModel), localModelPlaceBlock(local)].filter(Boolean).join(' · ')
        : `LM Studio, MLX or any server that speaks OpenAI’s format.`,
      status: statuses.local,
      add: 'Add',
    },
    {
      id: 'claude-api' as const,
      mark: 'claude' as const,
      name: 'Claude API',
      set: keys.claude.saved,
      line: keys.claude.saved ? keyLineBlock(keys.claude.hint) : 'A key from console.anthropic.com, paid per use.',
      status: statuses['claude-api'],
      add: 'Add key',
    },
    {
      id: 'openai' as const,
      mark: 'openai' as const,
      name: 'OpenAI',
      set: keys.openai.saved,
      line: keys.openai.saved ? keyLineBlock(keys.openai.hint) : 'A key from platform.openai.com, paid per use.',
      status: statuses.openai,
      add: 'Add key',
    },
    {
      id: 'azure' as const,
      mark: 'azure' as const,
      name: 'Azure OpenAI',
      set: keys.azure.saved,
      line: keys.azure.saved ? `${keyLineBlock(keys.azure.hint)}${keys.azure.deployment ? ` · ${keys.azure.deployment}` : ''}` : 'A key, endpoint and deployment from Azure.',
      status: statuses.azure,
      add: 'Add key',
    },
  ]
}

function AiConnectionRowsBlock({ state, reread: rereadKeys, snapshot, refreshing, onRefresh, onChanged }: AiConnectionsPropsBlock & { state: AiKeysStateOrch; reread: () => Promise<void> }) {
  const { keys, unmoved } = state
  const [open, setOpen] = useState<ConnectionIdBlock | null>(null)
  const connections = useAiConnectionsBlock({ state, rereadKeys, snapshot, onChanged })
  const { device, reread } = connections
  const cli = snapshot?.providers.find(p => p.id === 'claude-cli') ?? null
  const again = useTabTaskBlock((first?: () => Promise<unknown>) => Promise.resolve(first?.()).then(reread))
  const rows = connectionRowsOf(connections, cli)
  const rowOf = (row: (typeof rows)[number]) => (
    <ConnectionRowBlock key={row.id} mark={row.mark} name={row.name} line={row.line} status={row.status} addLabel={row.add} onOpen={() => setOpen(row.id)} />
  )
  const unset = rows.filter(row => !row.set)

  return (
    <>
      {keys.problem && <SettingsRowBlock label="The saved AI keys could not be read" description={keys.problem} inline control={<Button type="button" variant="outline" busy={again.busy} onClick={() => { void again.run() }}>Try again</Button>} />}
      {unmoved.ids.length > 0 && (
        <SettingsRowBlock
          label="Some AI keys are not protected yet"
          description={`${unmoved.ids.map(id => UNMOVED_NAMES[id]).join(', ')}: still in the app’s own storage on ${device}, because the move to its Keychain did not work. ${unmoved.why ?? ''}`}
          inline
          control={<Button type="button" variant="outline" busy={again.busy} onClick={() => { void again.run(retryMovingAiKeysOrch) }}>Try again</Button>}
        />
      )}
      {rows.filter(row => row.set).map(rowOf)}
      {unset.length > 0 && (
        <SettingsFoldRowBlock label="Add an AI" description={unset.map(row => row.name).join(', ')} defaultOpen={rows.every(row => !row.set)}>
          {unset.map(rowOf)}
        </SettingsFoldRowBlock>
      )}

      {open === 'local' && <LocalModelSheetBlock connections={connections} onClose={() => setOpen(null)} />}
      {open === 'claude-cli' && <ClaudeCodeSheetBlock cli={cli} refreshing={refreshing} onRefresh={onRefresh} onClose={() => setOpen(null)} />}
      {open === 'claude-api' && <ClaudeApiSheetBlock connections={connections} onClose={() => setOpen(null)} />}
      {open === 'openai' && <OpenAiSheetBlock connections={connections} onClose={() => setOpen(null)} />}
      {open === 'azure' && <AzureSheetBlock connections={connections} onClose={() => setOpen(null)} />}
    </>
  )
}
