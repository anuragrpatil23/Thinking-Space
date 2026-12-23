// Provider adapter for any OpenAI-compatible server: mlx_lm.server, LM Studio,
// Ollama's `/v1` shim, llama.cpp server, vLLM, OpenAI proper.
//
// Which model, how much it reads, and whether it thinks are localModelBlock's to
// decide; this file only puts them into the request.

import { knownAiKeysBlock, requestAiBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import {
  askLocalModelBlock,
  localThinkingFieldsBlock,
  sendToLocalModelBlock,
  type LocalModelBlock,
} from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { toJsonSchemaBlock } from '@/services/lego_blocks/units/intelligence/schemaBlock'
import { isEngineSupervisedBlock } from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import type {
  IntelligenceFinishReason,
  IntelligenceRequest,
  IntelligenceResponse,
} from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'
import type {
  IntelligenceProvider,
  ProviderAvailability,
} from './providerInterfaceBlock'

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    finish_reason?: string
    message?: {
      content?: string | null
      // mlx_lm.server ≥0.31 emits reasoning in a separate top-level field
      // instead of inline <think> tags. Handle both.
      reasoning?: string | null
      // Never requested, but a server's parser can still report one.
      tool_calls?: Array<{ function?: { name?: string } }>
    }
  }>
  model?: string
  usage?: { prompt_tokens?: number; completion_tokens?: number }
  system_fingerprint?: string
  error?: { message?: string }
}

function normalizeMessages(request: IntelligenceRequest): Array<Record<string, unknown>> {
  return [
    { role: 'system', content: request.system },
    ...request.messages.map(m => ({ role: m.role, content: m.content })),
  ]
}

function attachResponseFormat(body: Record<string, unknown>, request: IntelligenceRequest, local: LocalModelBlock): void {
  if (!request.responseSchema || !local.profile.supportsJsonSchema) return
  body.response_format = {
    type: 'json_schema',
    json_schema: {
      name: 'output',
      strict: true,
      schema: toJsonSchemaBlock(request.responseSchema),
    },
  }
}

function normalizeFinishReason(raw: string | undefined, sawToolCall: boolean): IntelligenceFinishReason {
  if (sawToolCall) return 'tool_calls'
  switch (raw) {
    case 'tool_calls': return 'tool_calls'
    case 'length': return 'length'
    case 'stop':
    case null:
    case undefined:
      return 'stop'
    default:
      return 'stop'
  }
}

export class OpenaiCompatProviderBlock implements IntelligenceProvider {
  readonly id = 'openai-compat' as const

  isConfigured(): boolean {
    return !!knownAiKeysBlock().local.baseUrl
  }

  async resolveModel(requested?: string) {
    const { model, profile } = await askLocalModelBlock({ requested })
    return model ? { model, profile } : null
  }

  async availability(force = false): Promise<ProviderAvailability> {
    const local = await askLocalModelBlock({ force })
    const { baseUrl, model, engine, server, profile } = local
    if (!local.saved) {
      return { available: false, defaultModel: null, details: {}, reason: 'Base URL not configured' }
    }
    if (!server) {
      // A supervised engine that is down is coming back: report available so
      // work still queues — the dispatch gate holds it until the engine is
      // ready — instead of every caller skipping its job for the restart window.
      if (isEngineSupervisedBlock() && model) {
        return {
          available: true,
          defaultModel: model,
          details: { baseUrl, engineState: engine.kind },
          reason: engine.reason ?? `Engine ${engine.kind}`,
        }
      }
      return { available: false, defaultModel: null, details: { baseUrl }, reason: 'Server unreachable' }
    }
    if (!model) {
      return {
        available: false,
        defaultModel: null,
        details: { baseUrl, family: server.family },
        reason: 'Server has no loaded model',
      }
    }
    return {
      available: true,
      defaultModel: model,
      details: {
        baseUrl,
        family: server.family,
        models: server.models,
        supportsTools: profile.supportsTools,
        supportsJsonSchema: profile.supportsJsonSchema,
        reasoningToggleLocation: server.reasoningToggleLocation,
        fingerprint: server.fingerprint,
      },
    }
  }

  async chat(request: IntelligenceRequest, signal: AbortSignal): Promise<IntelligenceResponse> {
    // Asked again here: the job may have waited in the queue through a model switch.
    return sendToLocalModelBlock({ requested: request.model }, local => this.send(request, local, signal))
  }

  private async send(request: IntelligenceRequest, local: LocalModelBlock, signal: AbortSignal): Promise<IntelligenceResponse> {
    if (!local.saved) throw new Error('openai-compat provider not configured')
    const model = local.model ?? request.model
    const body: Record<string, unknown> = {
      model,
      messages: normalizeMessages(request),
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      // Off unless asked for: a model that thinks unasked spends the answer's budget on it.
      ...(request.disableReasoning === false ? {} : localThinkingFieldsBlock(local, false)),
    }
    attachResponseFormat(body, request, local)

    const startedAt = performance.now()
    const res = await requestAiBlock({
      route: 'local-chat',
      body: JSON.stringify(body),
      requestId: request.requestId,
      jobId: request.jobId,
      ...(request.onlyThisComputer ? { onlyThisComputer: true } : {}),
    }, signal)
    const latencyMs = performance.now() - startedAt
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      const err = new Error(`openai-compat HTTP ${res.status}: ${text.slice(0, 200)}`)
      ;(err as Error & { httpStatus?: number }).httpStatus = res.status
      throw err
    }
    const parsed = (await res.json()) as OpenAiChatCompletionResponse
    const choice = parsed.choices?.[0]
    if (!choice) throw new Error('openai-compat: no choices in response')
    const sawToolCall = (choice.message?.tool_calls ?? []).some(tc => !!tc?.function?.name)
    return {
      content: choice.message?.content ?? '',
      reasoning: choice.message?.reasoning ?? '',
      finishReason: normalizeFinishReason(choice.finish_reason, sawToolCall),
      usage: {
        promptTokens: parsed.usage?.prompt_tokens ?? 0,
        completionTokens: parsed.usage?.completion_tokens ?? 0,
      },
      providerModel: parsed.model || model,
      latencyMs,
    }
  }
}

export const openaiCompatProvider = new OpenaiCompatProviderBlock()
