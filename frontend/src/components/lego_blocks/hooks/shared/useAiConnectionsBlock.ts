import { useState } from 'react'
import { useLocalModelBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelBlock'
import type { ConnectionStatusBlock as Status } from '@/components/lego_blocks/units/ConnectionRowBlock'
import { AnswerCutOffBlock } from '@/services/lego_blocks/integrations/aiChatBlock'
import type { AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { keptHowBlock, thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { removeAiKeyOrch, tryAndSaveAiKeyOrch, type AiKeysStateOrch } from '@/services/orchestrators/aiCredentialsOrch'
import { sendChatWithTelemetryOrch } from '@/services/orchestrators/chatOrch'
import type { DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'

type KeyIdBlock = 'claude' | 'openai' | 'azure' | 'local'
type KeyedConnectionBlock = 'claude-api' | 'openai' | 'azure'
interface KeyTestResult { ok: boolean; message?: string }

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
export async function pingProviderBlock(provider: AiProvider, name: string, keyName: string, draft = false): Promise<KeyTestResult> {
  try {
    const { response } = await sendChatWithTelemetryOrch(provider, [{ role: 'user', content: 'Reply with: ready' }], { draft }, { useCase: 'settings-test' })
    return response.content?.trim() ? { ok: true } : { ok: false, message: `${name} answered with nothing. Try again in a moment.` }
  } catch (err) {
    // It took the key and answered, more than fits: that is all this asks.
    if (err instanceof AnswerCutOffBlock) return { ok: true }
    return { ok: false, message: explainFailureBlock(name, err, keyName) }
  }
}

/** The services reached with a key: whose key, what the service calls itself, and what to do about a refused one. */
const SERVICES: Record<KeyedConnectionBlock, { keyId: 'claude' | 'openai' | 'azure'; provider: AiProvider; name: string; keyName: string }> = {
  'claude-api': { keyId: 'claude', provider: 'claude', name: 'Anthropic', keyName: 'make a new one at console.anthropic.com and paste it here.' },
  openai: { keyId: 'openai', provider: 'openai-codex', name: 'OpenAI', keyName: 'make a new one at platform.openai.com and paste it here.' },
  azure: { keyId: 'azure', provider: 'azure-gpt', name: 'Azure', keyName: 'check the key and endpoint under Keys and Endpoint.' },
}

/** Each connection's status, and what its sheet does with a key: try and keep it, test the saved one, remove it. */
export function useAiConnectionsBlock({ state, rereadKeys, snapshot, onChanged }: {
  state: AiKeysStateOrch
  rereadKeys: () => Promise<void>
  snapshot: DiagnosticsSnapshot | null
  onChanged: () => Promise<void> | void
}) {
  const { keys, unmoved } = state
  const [refused, setRefused] = useState<Partial<Record<KeyedConnectionBlock, boolean>>>({})
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')
  const { local, refresh: askLocal } = useLocalModelBlock()
  const claudeApi = snapshot?.providers.find(p => p.id === 'anthropic') ?? null

  const reread = async () => {
    await rereadKeys()
    await Promise.all([onChanged(), askLocal()])
  }
  // Try the key with one small request, and keep it only if the service took it.
  const saveAndTest = (id: KeyedConnectionBlock, more = {}) => async (key: string) => {
    const { keyId, provider, name, keyName } = SERVICES[id]
    const result = await tryAndSaveAiKeyOrch(keyId, { apiKey: key, ...more }, () => pingProviderBlock(provider, name, keyName, true))
    // A refused new key says nothing about the one still saved.
    if (result.ok) setRefused(prev => ({ ...prev, [id]: false }))
    await reread()
    return result
  }
  /** The same request with the saved key: only here can a refusal be about the key that is saved. */
  const testSaved = (id: KeyedConnectionBlock) => async () => {
    const { provider, name, keyName } = SERVICES[id]
    const result = await pingProviderBlock(provider, name, keyName)
    setRefused(prev => ({ ...prev, [id]: !result.ok && /did not accept/.test(result.message ?? '') }))
    return result
  }
  const keptHowOf = (keyId: KeyIdBlock) => (unmoved.ids.includes(keyId) ? '' : keptHowBlock())
  const remove = (keyId: KeyIdBlock) => async () => {
    await removeAiKeyOrch(keyId)
    await reread()
  }
  const statusOf = (id: KeyedConnectionBlock, saved: boolean, answers: boolean | undefined): Status => {
    if (!saved) return 'not-set'
    if (refused[id]) return 'refused'
    if (answers === false) return 'not-answering'
    return answers ? 'connected' : 'saved'
  }

  const localSaved = keys.local.saved
  const localModel = local.model ?? keys.local.model
  const localStatus: Status = !localSaved ? 'not-set' : local.up === null ? 'saved' : local.up ? 'connected' : 'not-answering'
  const statuses = {
    local: localStatus,
    'claude-api': statusOf('claude-api', keys.claude.saved, claudeApi && !claudeApi.available ? false : undefined), // a key that is there is not a key that was tried
    openai: statusOf('openai', keys.openai.saved, undefined),
    azure: statusOf('azure', keys.azure.saved, undefined),
  }
  /** What the sheets of the services reached with a key have in common. */
  const keySheet = (id: KeyedConnectionBlock, more = {}) => {
    const { keyId } = SERVICES[id]
    const saved = keys[keyId]
    return {
      status: statuses[id],
      savedHint: saved.saved ? saved.hint || 'saved' : null,
      saveAndTest: saveAndTest(id, more),
      test: testSaved(id),
      remove: saved.saved ? remove(keyId) : undefined,
      keptWhere: device,
      keptHow: keptHowOf(keyId),
      testedId: keyId,
    }
  }

  return { keys, device, local, localModel, statuses, reread, keptHowOf, remove, keySheet }
}

export type AiConnectionsBlock = ReturnType<typeof useAiConnectionsBlock>
