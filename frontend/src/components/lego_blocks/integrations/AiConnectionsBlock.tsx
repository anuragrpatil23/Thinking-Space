// How the app reaches each AI: the local server, the Claude Code CLI, and the API
// keys. One quiet row each (its mark, one line, a status, an arrow); the row opens
// the connection's sheet, where its key is typed, tested, replaced or removed.
// Save tests a key with one small request and puts the old one back if it is
// refused. Stored on this device only (aiCredentialsOrch), as before.

import { useEffect, useState } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ConnectionRowBlock, ConnectionStatusBlock, type ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { ConnectionMarkBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { ConnectionKeySheetBlock, type KeyTestResultBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'
import { sendChatWithTelemetryOrch } from '@/services/orchestrators/chatOrch'
import type { AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import {
  getNativeAiLoginStateOrch,
  setNativeAzureLoginOrch,
  setNativeClaudeLoginOrch,
  setNativeOpenAiLoginOrch,
  setNativeOpenSourceAiLoginOrch,
} from '@/services/orchestrators/aiCredentialsOrch'
import {
  discoverLocalServersBlock,
  type DiscoveredLocalServer,
} from '@/services/lego_blocks/units/intelligence/localServerDiscoveryBlock'
import { setManualOpenSourceAiCredentialsBlock } from '@/services/lego_blocks/integrations/aiCredentialStoreBlock'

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
  if (found === null) return <p className="text-xs text-muted-foreground">Checking the other local ports…</p>
  if (found.length === 0) return <p className="text-xs text-muted-foreground">Nothing answers on the known local ports. Start your model server, then Refresh.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {found.map(server => (
        <Button key={server.baseUrl} size="sm" variant="outline" onClick={() => onUse(server.baseUrl)}>
          Use {server.runtime} at {hostOfBlock(server.baseUrl)}
        </Button>
      ))}
    </div>
  )
}

/** The last four characters of a saved key, the only part that is ever shown. */
function lastFourBlock(key: string): string | null {
  const trimmed = key.trim()
  return trimmed ? trimmed.slice(-4) : null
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
async function pingProviderBlock(provider: AiProvider, name: string, keyName: string): Promise<KeyTestResultBlock> {
  try {
    const { response } = await sendChatWithTelemetryOrch(provider, [{ role: 'user', content: 'Reply with: ready' }], {}, { useCase: 'settings-test' })
    return response.content?.trim() ? { ok: true } : { ok: false, message: `${name} answered with nothing. Try again in a moment.` }
  } catch (err) {
    return { ok: false, message: explainFailureBlock(name, err, keyName) }
  }
}

export default function AiConnectionsBlock({ snapshot, refreshing, onRefresh, onChanged, onMessage }: {
  snapshot: DiagnosticsSnapshot | null
  refreshing: boolean
  onRefresh: () => void
  /** A connection changed: re-read providers and status */
  onChanged: () => Promise<void> | void
  onMessage: (text: string, isError?: boolean) => void
}) {
  const [login, setLogin] = useState(() => getNativeAiLoginStateOrch())
  const [open, setOpen] = useState<ConnectionIdBlock | null>(null)
  const [refused, setRefused] = useState<Partial<Record<ConnectionIdBlock, boolean>>>({})
  const [localDraft, setLocalDraft] = useState({ baseUrl: login.openSourceAiBaseUrl, model: login.openSourceAiModel })
  const [azureDraft, setAzureDraft] = useState({ endpoint: login.azureEndpoint, deployment: login.azureDeployment, apiVersion: login.azureApiVersion })
  const [detecting, setDetecting] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredLocalServer[]>([])
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')
  const local = snapshot?.providers.find(p => p.id === 'openai-compat') ?? null
  const cli = snapshot?.providers.find(p => p.id === 'claude-cli') ?? null
  const claudeApi = snapshot?.providers.find(p => p.id === 'anthropic') ?? null

  const reread = async () => {
    const next = getNativeAiLoginStateOrch()
    setLogin(next)
    await onChanged()
    return next
  }
  const openSheet = (id: ConnectionIdBlock) => {
    const now = getNativeAiLoginStateOrch()
    setLogin(now)
    setLocalDraft({ baseUrl: now.openSourceAiBaseUrl, model: now.openSourceAiModel })
    setAzureDraft({ endpoint: now.azureEndpoint, deployment: now.azureDeployment, apiVersion: now.azureApiVersion })
    setDiscovered([])
    setOpen(id)
  }
  // Save, send one small request, and put the old key back if it is refused.
  const saveAndTest = (id: ConnectionIdBlock, provider: AiProvider, name: string, keyName: string, write: (key: string) => void, previous: string) => async (key: string) => {
    write(key)
    const result = await pingProviderBlock(provider, name, keyName)
    if (!result.ok) write(previous)
    setRefused(prev => ({ ...prev, [id]: !result.ok && /did not accept/.test(result.message ?? '') }))
    await reread()
    return result
  }
  const statusOf = (id: ConnectionIdBlock, saved: boolean, answers: boolean | undefined): Status => {
    if (!saved) return 'not-set'
    if (refused[id]) return 'refused'
    if (answers === false) return 'not-answering'
    return answers ? 'connected' : 'saved'
  }

  const localSaved = Boolean(login.openSourceAiBaseUrl)
  const localModel = local?.defaultModel ?? login.openSourceAiModel
  const localStatus: Status = !localSaved ? 'not-set' : local?.available ? 'connected' : 'not-answering'
  const claudeStatus = statusOf('claude-api', Boolean(login.claudeApiKey), claudeApi ? claudeApi.available : undefined)
  const openAiStatus = statusOf('openai', Boolean(login.openAiApiKey), undefined)
  const azureStatus = statusOf('azure', Boolean(login.azureApiKey), undefined)

  return (
    <>
      <ConnectionRowBlock
        mark="server"
        name="Local model server"
        line={localSaved ? `${hostOfBlock(login.openSourceAiBaseUrl)}${localModel ? ` · ${localModel}` : ''}${local?.reason && !local.available ? ` · ${local.reason}` : ''}` : 'LM Studio, MLX or any OpenAI-compatible server on this Mac.'}
        status={localStatus}
        addLabel="Add server"
        onOpen={() => openSheet('local')}
      />
      <ConnectionRowBlock
        mark="claudeCode"
        name="Claude Code"
        line={cli?.available ? `Your Claude subscription, through the CLI on this Mac${cli.defaultModel ? ` · ${cli.defaultModel}` : ''}` : (cli?.reason ?? 'Uses the Claude Code CLI signed in on this Mac.')}
        status={cli?.available ? 'connected' : cli?.configured ? 'not-answering' : 'not-set'}
        onOpen={() => openSheet('claude-cli')}
      />
      <ConnectionRowBlock
        mark="claude"
        name="Claude API"
        line={login.claudeApiKey ? `Key ending …${lastFourBlock(login.claudeApiKey)}` : <>An Anthropic API key, billed per use. Create one at console.anthropic.com</>}
        status={claudeStatus}
        addLabel="Add key"
        onOpen={() => openSheet('claude-api')}
      />
      <ConnectionRowBlock
        mark="openai"
        name="OpenAI"
        line={login.openAiApiKey ? `Key ending …${lastFourBlock(login.openAiApiKey)}` : 'An OpenAI API key. Create one at platform.openai.com'}
        status={openAiStatus}
        addLabel="Add key"
        onOpen={() => openSheet('openai')}
      />
      <ConnectionRowBlock
        mark="azure"
        name="Azure OpenAI"
        line={login.azureApiKey ? `Key ending …${lastFourBlock(login.azureApiKey)}${login.azureDeployment ? ` · ${login.azureDeployment}` : ''}` : 'A key, endpoint and deployment from Azure.'}
        status={azureStatus}
        addLabel="Add key"
        onOpen={() => openSheet('azure')}
      />

      {open === 'local' && (
        <ConnectionKeySheetBlock
          mark="server"
          name="Local model server"
          status={localStatus}
          savedHint={localSaved ? (lastFourBlock(login.openSourceAiApiKey) ?? 'none') : null}
          facts={[['Address', hostOfBlock(login.openSourceAiBaseUrl)], ['Model', localModel || 'Found on its own']]}
          placeholder="Usually none"
          keyOptional
          whereToGet="Most local servers need no key: leave it empty."
          extraFields={(
            <>
              {localStatus === 'not-answering' && (
                <ElsewhereOnLoopbackBlock
                  configured={login.openSourceAiBaseUrl}
                  onUse={(baseUrl) => {
                    // Base URL only: an empty model id means "auto-detect", and a pinned one stays as chosen
                    setManualOpenSourceAiCredentialsBlock({ baseUrl })
                    setLocalDraft(prev => ({ ...prev, baseUrl }))
                    void reread().then(() => onMessage(`Local model server moved to ${hostOfBlock(baseUrl)}.`))
                  }}
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={detecting}
                  onClick={() => {
                    setDetecting(true)
                    void discoverLocalServersBlock()
                      .then((found) => {
                        setDiscovered(found)
                        if (found.length === 0) onMessage('No local servers on the usual ports. Enter the address by hand.')
                      })
                      .catch(() => onMessage('Could not scan for local servers.', true))
                      .finally(() => setDetecting(false))
                  }}
                >
                  {detecting ? <span className="inline-flex items-center gap-2"><APP_ICONS.loading className="h-4 w-4 animate-spin" />Looking…</span> : 'Find servers on this Mac'}
                </Button>
                {discovered.map(server => (
                  <Button key={server.baseUrl} type="button" size="sm" variant="ghost" onClick={() => setLocalDraft({ baseUrl: server.baseUrl, model: server.models[0] ?? '' })}>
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
            const before = { baseUrl: login.openSourceAiBaseUrl, apiKey: login.openSourceAiApiKey, model: login.openSourceAiModel }
            setNativeOpenSourceAiLoginOrch({ baseUrl: localDraft.baseUrl, apiKey: key, model: localDraft.model })
            const result = await pingProviderBlock('opensource-ai', 'The local server', 'check the key it was started with.')
            if (!result.ok) setNativeOpenSourceAiLoginOrch(before)
            await reread()
            return result
          }}
          test={() => pingProviderBlock('opensource-ai', 'The local server', 'check the key it was started with.')}
          remove={localSaved ? async () => { setNativeOpenSourceAiLoginOrch({ baseUrl: '', apiKey: '', model: '' }); await reread() } : undefined}
          removeWarning="Anything set to use the local server stops until you add it again."
          savedNotice="Local model server saved."
          keptWhere={device}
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
              <Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={onRefresh}>{refreshing ? 'Checking…' : 'Check again'}</Button>
              <Button type="button" size="sm" onClick={() => setOpen(null)}>Done</Button>
            </>
          )}
        >
          <p className="text-body text-muted-foreground">
            {cli?.available
              ? `Your Claude subscription, through the Claude Code CLI signed in on this Mac${cli.defaultModel ? `, using ${cli.defaultModel}` : ''}. It needs no key here: sign in or out in your terminal with claude.`
              : (cli?.reason ?? 'Install the Claude Code CLI and sign in with claude in your terminal, then Check again.')}
          </p>
        </DialogBlock>
      )}

      {open === 'claude-api' && (
        <ConnectionKeySheetBlock
          mark="claude"
          name="Claude API"
          status={claudeStatus}
          savedHint={lastFourBlock(login.claudeApiKey)}
          placeholder="sk-ant-…"
          whereToGet="Make one at console.anthropic.com, under API keys, and paste it here."
          shapeCheck={(key) => key.startsWith('sk-ant-') ? { ok: true, text: 'Looks like a Claude key.' } : { ok: false, text: 'Claude keys start with sk-ant-.' }}
          saveAndTest={saveAndTest('claude-api', 'claude', 'Anthropic', 'make a new one at console.anthropic.com and paste it here.', setNativeClaudeLoginOrch, login.claudeApiKey)}
          test={() => pingProviderBlock('claude', 'Anthropic', 'make a new one at console.anthropic.com and paste it here.')}
          remove={login.claudeApiKey ? async () => { setNativeClaudeLoginOrch(''); await reread() } : undefined}
          removeWarning="Chat and writing that use the Claude API stop until you add a key again. Claude Code is not affected."
          savedNotice="Claude API key saved."
          keptWhere={device}
          testedId="claude"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'openai' && (
        <ConnectionKeySheetBlock
          mark="openai"
          name="OpenAI"
          status={openAiStatus}
          savedHint={lastFourBlock(login.openAiApiKey)}
          placeholder="sk-…"
          whereToGet="Make one at platform.openai.com, under API keys, and paste it here."
          shapeCheck={(key) => key.startsWith('sk-') ? { ok: true, text: 'Looks like an OpenAI key.' } : { ok: false, text: 'OpenAI keys start with sk-.' }}
          saveAndTest={saveAndTest('openai', 'openai-codex', 'OpenAI', 'make a new one at platform.openai.com and paste it here.', setNativeOpenAiLoginOrch, login.openAiApiKey)}
          test={() => pingProviderBlock('openai-codex', 'OpenAI', 'make a new one at platform.openai.com and paste it here.')}
          remove={login.openAiApiKey ? async () => { setNativeOpenAiLoginOrch(''); await reread() } : undefined}
          removeWarning="Anything set to use OpenAI stops until you add a key again."
          savedNotice="OpenAI key saved."
          keptWhere={device}
          testedId="openai"
          onClose={() => setOpen(null)}
        />
      )}

      {open === 'azure' && (
        <ConnectionKeySheetBlock
          mark="azure"
          name="Azure OpenAI"
          status={azureStatus}
          savedHint={lastFourBlock(login.azureApiKey)}
          facts={[['Deployment', login.azureDeployment || '—']]}
          placeholder="Azure API key"
          whereToGet="The key, endpoint and deployment are on your Azure OpenAI resource, under Keys and Endpoint."
          extraFields={(
            <div className="grid gap-2 sm:grid-cols-3">
              <InputBlock value={azureDraft.endpoint} onChange={(event) => setAzureDraft(prev => ({ ...prev, endpoint: event.target.value }))} placeholder="Endpoint" aria-label="Azure endpoint" />
              <InputBlock value={azureDraft.deployment} onChange={(event) => setAzureDraft(prev => ({ ...prev, deployment: event.target.value }))} placeholder="Deployment" aria-label="Azure deployment" />
              <InputBlock value={azureDraft.apiVersion} onChange={(event) => setAzureDraft(prev => ({ ...prev, apiVersion: event.target.value }))} placeholder="API version" aria-label="Azure API version" />
            </div>
          )}
          saveAndTest={async (key) => {
            const before = { apiKey: login.azureApiKey, endpoint: login.azureEndpoint, deployment: login.azureDeployment, apiVersion: login.azureApiVersion }
            setNativeAzureLoginOrch({ apiKey: key, ...azureDraft })
            const result = await pingProviderBlock('azure-gpt', 'Azure', 'check the key and endpoint under Keys and Endpoint.')
            if (!result.ok) setNativeAzureLoginOrch(before)
            setRefused(prev => ({ ...prev, azure: !result.ok && /did not accept/.test(result.message ?? '') }))
            await reread()
            return result
          }}
          test={() => pingProviderBlock('azure-gpt', 'Azure', 'check the key and endpoint under Keys and Endpoint.')}
          remove={login.azureApiKey ? async () => { setNativeAzureLoginOrch({ apiKey: '', endpoint: '', deployment: '', apiVersion: '' }); await reread() } : undefined}
          removeWarning="Anything set to use Azure OpenAI stops until you add it again."
          savedNotice="Azure OpenAI saved."
          keptWhere={device}
          testedId="azure"
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
