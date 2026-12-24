// The sheet of each AI connection: where its key is typed, tested, replaced or removed.
// A sheet starts from what is saved each time it opens.

import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { ConnectionStatusBlock } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { ConnectionMarkBlock } from '@/components/lego_blocks/units/ConnectionMarkBlock'
import { ConnectionKeySheetBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'
import ClaudePlanUsageRowBlock from '@/components/lego_blocks/integrations/ClaudePlanUsageRowBlock'
import { pingProviderBlock, type AiConnectionsBlock } from '@/components/lego_blocks/hooks/shared/useAiConnectionsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import { moveLocalServerOrch, tryAndSaveAiKeyOrch } from '@/services/orchestrators/aiCredentialsOrch'
import { discoverLocalServersBlock, type DiscoveredLocalServer } from '@/services/lego_blocks/units/intelligence/localServerDiscoveryBlock'

interface SheetProps {
  connections: AiConnectionsBlock
  onClose: () => void
}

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

/** Asks the usual ports of this Mac; what answers can be taken as the address. */
function FindServers({ onUse }: { onUse: (server: { baseUrl: string; model: string }) => void }) {
  const [detecting, setDetecting] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredLocalServer[]>([])
  return (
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
        <Button key={server.baseUrl} type="button" variant="outline" onClick={() => onUse({ baseUrl: server.baseUrl, model: server.models[0] ?? '' })}>
          {server.runtime} · {hostOfBlock(server.baseUrl)}
        </Button>
      ))}
    </div>
  )
}

export function LocalModelSheetBlock({ connections, onClose }: SheetProps) {
  const { keys, device, local, localModel, statuses, reread, keptHowOf, remove } = connections
  const [localDraft, setLocalDraft] = useState({ baseUrl: keys.local.baseUrl, model: keys.local.model })
  const localSaved = keys.local.saved
  const localStatus = statuses.local
  return (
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
          <FindServers onUse={setLocalDraft} />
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
      onClose={onClose}
    />
  )
}

export function ClaudeCodeSheetBlock({ cli, refreshing, onRefresh, onClose }: {
  cli: DiagnosticsSnapshot['providers'][number] | null
  refreshing: boolean
  onRefresh: () => void
  onClose: () => void
}) {
  return (
    <DialogBlock
      title="Claude Code"
      description={<span className="flex items-center gap-3"><ConnectionMarkBlock id="claudeCode" size={40} /><ConnectionStatusBlock status={cli?.available ? 'connected' : cli?.configured ? 'not-answering' : 'not-set'} /></span>}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onRefresh} busy={refreshing} busyLabel="Checking…">Check again</Button>
          <Button type="button" onClick={onClose}>Done</Button>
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
  )
}

export function ClaudeApiSheetBlock({ connections, onClose }: SheetProps) {
  return (
    <ConnectionKeySheetBlock
      {...connections.keySheet('claude-api')}
      mark="claude"
      name="Claude API"
      placeholder="sk-ant-…"
      whereToGet="Make one at console.anthropic.com, under API keys, and paste it here."
      shapeCheck={(key) => key.startsWith('sk-ant-') ? { ok: true, text: 'Looks like a Claude key.' } : { ok: false, text: 'Claude keys start with sk-ant-.' }}
      removeWarning="Chat and writing that use the Claude API stop until you add a key again. Claude Code is not affected."
      savedNotice="Claude API key saved."
      onClose={onClose}
    />
  )
}

export function OpenAiSheetBlock({ connections, onClose }: SheetProps) {
  return (
    <ConnectionKeySheetBlock
      {...connections.keySheet('openai')}
      mark="openai"
      name="OpenAI"
      placeholder="sk-…"
      whereToGet="Make one at platform.openai.com, under API keys, and paste it here."
      shapeCheck={(key) => key.startsWith('sk-') ? { ok: true, text: 'Looks like an OpenAI key.' } : { ok: false, text: 'OpenAI keys start with sk-.' }}
      removeWarning="Anything set to use OpenAI stops until you add a key again."
      savedNotice="OpenAI key saved."
      onClose={onClose}
    />
  )
}

export function AzureSheetBlock({ connections, onClose }: SheetProps) {
  const { keys } = connections
  const [azureDraft, setAzureDraft] = useState({ endpoint: keys.azure.endpoint, deployment: keys.azure.deployment, apiVersion: keys.azure.apiVersion })
  return (
    <ConnectionKeySheetBlock
      {...connections.keySheet('azure', azureDraft)}
      mark="azure"
      name="Azure OpenAI"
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
      removeWarning="Anything set to use Azure OpenAI stops until you add it again."
      savedNotice="Azure OpenAI saved."
      onClose={onClose}
    />
  )
}
