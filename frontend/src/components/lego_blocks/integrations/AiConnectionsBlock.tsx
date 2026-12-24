// How the app reaches each AI: the local server, the Claude Code CLI, and the API
// keys. One quiet row each (its mark, one line, a status, an arrow); the row opens
// the connection's sheet, where its key is typed, tested, replaced or removed.
// Save tries a key with one small request and keeps it only if that worked; until
// then the old one stays. The keys are held outside this page (aiCredentialsOrch):
// it is told which are saved and their last four characters. The ones not set up are
// folded under "Add an AI", so the list shows what is in use.

import { useCallback, useEffect, useState } from 'react'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ConnectionRowBlock, ConnectionStatusBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { ConnectionMarkBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { ConnectionKeySheetBlock, type KeyTestResultBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'
import { sendChatWithTelemetryOrch } from '@/services/orchestrators/chatOrch'
import type { AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { SettingsFoldRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import ClaudePlanUsageRowBlock from '@/components/lego_blocks/integrations/ClaudePlanUsageRowBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { useLocalModelBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelBlock'
import { localModelPlaceBlock } from '@/components/lego_blocks/integrations/LocalModelSettingsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { shortAiModelNameBlock, spokenAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { keptHowBlock, thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import {
  moveLocalServerOrch,
  readAiKeysStateOrch,
  removeAiKeyOrch,
  retryMovingAiKeysOrch,
  tryAndSaveAiKeyOrch,
  type AiKeysStateOrch,
} from '@/services/orchestrators/aiCredentialsOrch'
import {
  discoverLocalServersBlock,
  type DiscoveredLocalServer,
} from '@/services/lego_blocks/units/intelligence/localServerDiscoveryBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

type ConnectionIdBlock = 'local' | 'claude-cli' | 'claude-api' | 'openai' | 'azure'
function hostOfBlock(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/** The configured local port is dead, but a runtime often answers on another known port: offer it. */
function ElsewhereOnLoopbackBlock({ configured, onUse }: { configured: string; onUse: (baseUrl: string) => void }) {
  const [found, setFound] = useState<DiscoveredLocalServer[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void discoverLocalServersBlock(controller.signal)
      .then(servers => setFound(servers.filter(s => s.baseUrl !== configured)))
      .catch(() => setFound([]))
    return () => controller.abort()
  }, [configured])
  if (found === null) return <StateLineBlock inline kind="waiting">Looking at the other local ports…</StateLineBlock>
  if (found.length === 0) return <StateLineBlock inline kind="empty">Nothing answers on the known local ports. Start your model server, then Refresh.</StateLineBlock>
  return (
    <div className="flex flex-wrap gap-2">
      {found.map(server => (
        <Button key={server.baseUrl} variant="outline" onClick={() => onUse(server.baseUrl)}>
          Use {server.runtime} at {hostOfBlock(server.baseUrl)}
        </Button>
      ))}
    </div>
  )
}

/** "Key ending …7Qa2", or just that there is one when it is too short to show a part of. */
const keyLineBlock = (hint: string) => (hint ? `Key ending …${hint}` : 'Key saved')

const UNMOVED_NAMES: Record<AiKeysStateOrch['unmoved']['ids'][number], string> = {
  claude: 'Claude API', openai: 'OpenAI', azure: 'Azure OpenAI', local: 'Local model', claudeSignIn: 'the Claude sign-in', codexSignIn: 'the Codex sign-in',
}

/** A failed request, said plainly: a refused key, a server not answering, or what the service said. */
function explainFailureBlock(name: string, err: unknown, keyName: string): string {
  const text = err instanceof Error ? err.message : String(err)
  if (/\b(401|403)\b|invalid.{0,20}(key|api|x-api-key|auth)|incorrect api key|unauthori[sz]ed|authentication/i.test(text)) {
    return `${name} did not accept this key. It may have been revoked: ${keyName}`
  }
  if (/fetch|network|ECONNREFUSED|timed? ?out|Failed to fetch|unreachable/i.test(text)) return `${name} did not answer: ${text.slice(0, 160)}`
  return `${name} said: ${text.slice(0, 200)}`
}

/** One small request through the app's own path for this provider: proof the key works. */
async function pingProviderBlock(provider: AiProvider, name: string, keyName: string, draft = false): Promise<KeyTestResultBlock> {
  try {
    const { response } = await sendChatWithTelemetryOrch(provider, [{ role: 'user', content: 'Reply with: ready' }], { draft }, { useCase: 'settings-test' })
    return response.content?.trim() ? { ok: true } : { ok: false, message: `${name} answered with nothing. Try again in a moment.` }
  } catch (err) {
    return { ok: false, message: explainFailureBlock(name, err, keyName) }
  }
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

function AiConnectionRowsBlock({ state, reread: rereadKeys, snapshot, refreshing, onRefresh, onChanged }: AiConnectionsPropsBlock & { state: AiKeysStateOrch; reread: () => Promise<void> }) {
  const { keys, unmoved } = state
  const [open, setOpen] = useState<ConnectionIdBlock | null>(null)
  const [refused, setRefused] = useState<Partial<Record<ConnectionIdBlock, boolean>>>({})
  const [localDraft, setLocalDraft] = useState({ baseUrl: keys.local.baseUrl, model: keys.local.model })
  const [azureDraft, setAzureDraft] = useState({ endpoint: keys.azure.endpoint, deployment: keys.azure.deployment, apiVersion: keys.azure.apiVersion })
  const [detecting, setDetecting] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredLocalServer[]>([])
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')
  const { local, refresh: askLocal } = useLocalModelBlock()
  const cli = snapshot?.providers.find(p => p.id === 'claude-cli') ?? null
  const claudeApi = snapshot?.providers.find(p => p.id === 'anthropic') ?? null

  const reread = async () => {
    await rereadKeys()
    await Promise.all([onChanged(), askLocal()])
  }
  const again = useTabTaskBlock((first?: () => Promise<unknown>) => Promise.resolve(first?.()).then(reread))
  const openSheet = (id: ConnectionIdBlock) => {
    setLocalDraft({ baseUrl: keys.local.baseUrl, model: keys.local.model })
    setAzureDraft({ endpoint: keys.azure.endpoint, deployment: keys.azure.deployment, apiVersion: keys.azure.apiVersion })
    setDiscovered([])
    setOpen(id)
  }
  // Try the key with one small request, and keep it only if the service took it.
  const saveAndTest = (id: 'claude-api' | 'openai' | 'azure', keyId: 'claude' | 'openai' | 'azure', provider: AiProvider, name: string, keyName: string, more = {}) => async (key: string) => {
    const result = await tryAndSaveAiKeyOrch(keyId, { apiKey: key, ...more }, () => pingProviderBlock(provider, name, keyName, true))
    // A refused new key says nothing about the one still saved.
    if (result.ok) setRefused(prev => ({ ...prev, [id]: false }))
    await reread()
    return result
  }
  /** The same request with the saved key: only here can a refusal be about the key that is saved. */
  const testSaved = (id: ConnectionIdBlock, provider: AiProvider, name: string, keyName: string) => async () => {
    const result = await pingProviderBlock(provider, name, keyName)
    setRefused(prev => ({ ...prev, [id]: !result.ok && /did not accept/.test(result.message ?? '') }))
    return result
  }
  const keptHowOf = (keyId: 'claude' | 'openai' | 'azure' | 'local') => (unmoved.ids.includes(keyId) ? '' : keptHowBlock())
  const remove = (keyId: 'claude' | 'openai' | 'azure' | 'local') => async () => {
    await removeAiKeyOrch(keyId)
    await reread()
  }
  const statusOf = (id: ConnectionIdBlock, saved: boolean, answers: boolean | undefined): Status => {
    if (!saved) return 'not-set'
    if (refused[id]) return 'refused'
    if (answers === false) return 'not-answering'
    return answers ? 'connected' : 'saved'
  }

  const localSaved = keys.local.saved
  const localModel = local.model ?? keys.local.model
  const localStatus: Status = !localSaved ? 'not-set' : local.up === null ? 'saved' : local.up ? 'connected' : 'not-answering'
  const claudeStatus = statusOf('claude-api', keys.claude.saved, claudeApi && !claudeApi.available ? false : undefined) // a key that is there is not a key that was tried
  const openAiStatus = statusOf('openai', keys.openai.saved, undefined)
  const azureStatus = statusOf('azure', keys.azure.saved, undefined)

  // One entry per AI; the ones with nothing saved wait under "Add an AI". Claude Code is the
  // Mac's own sign-in, so it is listed only there, and only once it has been looked for.
  const rows = [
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
      set: localSaved,
      line: localSaved
        ? [localModel && spokenAiModelNameBlock(localModel), localModelPlaceBlock(local)].filter(Boolean).join(' · ')
        : `LM Studio, MLX or any server that speaks OpenAI’s format.`,
      status: localStatus,
      add: 'Add',
    },
    {
      id: 'claude-api' as const,
      mark: 'claude' as const,
      name: 'Claude API',
      set: keys.claude.saved,
      line: keys.claude.saved ? keyLineBlock(keys.claude.hint) : 'A key from console.anthropic.com, paid per use.',
      status: claudeStatus,
      add: 'Add key',
    },
    {
      id: 'openai' as const,
      mark: 'openai' as const,
      name: 'OpenAI',
      set: keys.openai.saved,
      line: keys.openai.saved ? keyLineBlock(keys.openai.hint) : 'A key from platform.openai.com, paid per use.',
      status: openAiStatus,
      add: 'Add key',
    },
    {
      id: 'azure' as const,
      mark: 'azure' as const,
      name: 'Azure OpenAI',
      set: keys.azure.saved,
      line: keys.azure.saved ? `${keyLineBlock(keys.azure.hint)}${keys.azure.deployment ? ` · ${keys.azure.deployment}` : ''}` : 'A key, endpoint and deployment from Azure.',
      status: azureStatus,
      add: 'Add key',
    },
  ]
  const rowOf = (row: (typeof rows)[number]) => (
    <ConnectionRowBlock key={row.id} mark={row.mark} name={row.name} line={row.line} status={row.status} addLabel={row.add} onOpen={() => openSheet(row.id)} />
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

      {open === 'local' && (
        <ConnectionKeySheetBlock
          mark="server"
          name="Local model"
          status={localStatus}
          savedHint={localSaved ? (keys.local.hint || (keys.local.hasKey ? 'saved' : 'none')) : null}
          facts={[['Address', hostOfBlock(keys.local.baseUrl)], ['Model', localModel || 'Found on its own'], ...local.notices.map((notice): [string, string] => ['Note', notice.text])]}
          placeholder="Usually none"
          keyOptional
          whereToGet="Most local servers need no key: leave it empty."
          extraFields={(
            <>
              {localStatus === 'not-answering' && (
                <ElsewhereOnLoopbackBlock
                  configured={keys.local.baseUrl}
                  onUse={(baseUrl) => {
                    // Base URL only: an empty model id means "auto-detect", and a pinned one stays as chosen
                    setLocalDraft(prev => ({ ...prev, baseUrl }))
                    void moveLocalServerOrch(baseUrl).then(reread)
                      .then(() => showTabNoticeBlock({ text: `Local model moved to ${hostOfBlock(baseUrl)}.` }))
                      .catch((error: unknown) => showTabErrorNoticeBlock('Could not save the address', error))
                  }}
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  busy={detecting}
                  onClick={() => {
                    setDetecting(true)
                    void discoverLocalServersBlock()
                      .then((found) => {
                        setDiscovered(found)
                        if (found.length === 0) showTabNoticeBlock({ text: 'No local servers on the usual ports. Enter the address by hand.' })
                      })
                      .catch(() => showTabNoticeBlock({ text: 'Could not scan for local servers.' }))
                      .finally(() => setDetecting(false))
                  }}
                >
                  Find servers on this Mac
                </Button>
                {discovered.map(server => (
                  <Button key={server.baseUrl} type="button" variant="outline" onClick={() => setLocalDraft({ baseUrl: server.baseUrl, model: server.models[0] ?? '' })}>
                    {server.runtime} · {hostOfBlock(server.baseUrl)}
                  </Button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5 text-label font-medium text-muted-foreground">
                Address
                <InputBlock value={localDraft.baseUrl} onChange={(event) => setLocalDraft(prev => ({ ...prev, baseUrl: event.target.value }))} placeholder="http://127.0.0.1:1234/v1" aria-label="Local server address" />
              </label>
              <label className="flex flex-col gap-1.5 text-label font-medium text-muted-foreground">
                Model
                <InputBlock value={localDraft.model} onChange={(event) => setLocalDraft(prev => ({ ...prev, model: event.target.value }))} placeholder="Empty: found on its own" aria-label="Local model id" />
              </label>
            </>
          )}
          saveAndTest={async (key) => {
            const result = await tryAndSaveAiKeyOrch('local', { baseUrl: localDraft.baseUrl, apiKey: key, model: localDraft.model }, () => pingProviderBlock('opensource-ai', 'The local server', 'check the key it was started with.', true))
            await reread()
            return result
          }}
          test={() => pingProviderBlock('opensource-ai', 'The local server', 'check the key it was started with.')}
          remove={localSaved ? remove('local') : undefined}
          removeWarning="Anything set to use the local server stops until you add it again."
          savedNotice="Local model saved."
          keptWhere={device}
          keptHow={keptHowOf('local')}
          testedId="server"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'claude-cli' && (
        <DialogBlock
          title="Claude Code"
          description={<span className="flex items-center gap-3"><ConnectionMarkBlock id="claudeCode" size={40} /><ConnectionStatusBlock status={cli?.available ? 'connected' : cli?.configured ? 'not-answering' : 'not-set'} /></span>}
          onClose={() => setOpen(null)}
          footer={(
            <>
              <Button type="button" variant="outline" onClick={onRefresh} busy={refreshing} busyLabel="Checking…">Check again</Button>
              <Button type="button" onClick={() => setOpen(null)}>Done</Button>
            </>
          )}
        >
          <p className="text-body text-muted-foreground">
            {cli?.available
              ? `Your Claude subscription, through the Claude Code CLI signed in on this Mac${cli.defaultModel ? `, using ${cli.defaultModel}` : ''}. It needs no key here: sign in or out in your terminal with claude.`
              : (cli?.reason ?? 'Install the Claude Code CLI and sign in with claude in your terminal, then Check again.')}
          </p>
          <ClaudePlanUsageRowBlock />
        </DialogBlock>
      )}

      {open === 'claude-api' && (
        <ConnectionKeySheetBlock
          mark="claude"
          name="Claude API"
          status={claudeStatus}
          savedHint={keys.claude.saved ? keys.claude.hint || 'saved' : null}
          placeholder="sk-ant-…"
          whereToGet="Make one at console.anthropic.com, under API keys, and paste it here."
          shapeCheck={(key) => key.startsWith('sk-ant-') ? { ok: true, text: 'Looks like a Claude key.' } : { ok: false, text: 'Claude keys start with sk-ant-.' }}
          saveAndTest={saveAndTest('claude-api', 'claude', 'claude', 'Anthropic', 'make a new one at console.anthropic.com and paste it here.')}
          test={testSaved('claude-api', 'claude', 'Anthropic', 'make a new one at console.anthropic.com and paste it here.')}
          remove={keys.claude.saved ? remove('claude') : undefined}
          removeWarning="Chat and writing that use the Claude API stop until you add a key again. Claude Code is not affected."
          savedNotice="Claude API key saved."
          keptWhere={device}
          keptHow={keptHowOf('claude')}
          testedId="claude"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'openai' && (
        <ConnectionKeySheetBlock
          mark="openai"
          name="OpenAI"
          status={openAiStatus}
          savedHint={keys.openai.saved ? keys.openai.hint || 'saved' : null}
          placeholder="sk-…"
          whereToGet="Make one at platform.openai.com, under API keys, and paste it here."
          shapeCheck={(key) => key.startsWith('sk-') ? { ok: true, text: 'Looks like an OpenAI key.' } : { ok: false, text: 'OpenAI keys start with sk-.' }}
          saveAndTest={saveAndTest('openai', 'openai', 'openai-codex', 'OpenAI', 'make a new one at platform.openai.com and paste it here.')}
          test={testSaved('openai', 'openai-codex', 'OpenAI', 'make a new one at platform.openai.com and paste it here.')}
          remove={keys.openai.saved ? remove('openai') : undefined}
          removeWarning="Anything set to use OpenAI stops until you add a key again."
          savedNotice="OpenAI key saved."
          keptWhere={device}
          keptHow={keptHowOf('openai')}
          testedId="openai"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'azure' && (
        <ConnectionKeySheetBlock
          mark="azure"
          name="Azure OpenAI"
          status={azureStatus}
          savedHint={keys.azure.saved ? keys.azure.hint || 'saved' : null}
          facts={[['Deployment', keys.azure.deployment || '—']]}
          placeholder="Azure API key"
          whereToGet="The key, endpoint and deployment are on your Azure OpenAI resource, under Keys and Endpoint."
          extraFields={(
            <div className="grid gap-2 sm:grid-cols-3">
              <InputBlock value={azureDraft.endpoint} onChange={(event) => setAzureDraft(prev => ({ ...prev, endpoint: event.target.value }))} placeholder="Endpoint" aria-label="Azure endpoint" />
              <InputBlock value={azureDraft.deployment} onChange={(event) => setAzureDraft(prev => ({ ...prev, deployment: event.target.value }))} placeholder="Deployment" aria-label="Azure deployment" />
              <InputBlock value={azureDraft.apiVersion} onChange={(event) => setAzureDraft(prev => ({ ...prev, apiVersion: event.target.value }))} placeholder="API version" aria-label="Azure API version" />
            </div>
          )}
          saveAndTest={saveAndTest('azure', 'azure', 'azure-gpt', 'Azure', 'check the key and endpoint under Keys and Endpoint.', azureDraft)}
          test={testSaved('azure', 'azure-gpt', 'Azure', 'check the key and endpoint under Keys and Endpoint.')}
          remove={keys.azure.saved ? remove('azure') : undefined}
          removeWarning="Anything set to use Azure OpenAI stops until you add it again."
          savedNotice="Azure OpenAI saved."
          keptWhere={device}
          keptHow={keptHowOf('azure')}
          testedId="azure"
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
