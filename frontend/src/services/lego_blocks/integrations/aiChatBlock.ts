/**
 * AI chat block — sends messages to configured AI providers.
 *
 * Electron, iPhone, iPad: the libraries shape a request here; the key is added where it is held (aiKeysClientBlock.ts).
 * Web: no AI (it ran through the Python backend, removed 2026-12-18).
 */

import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { defaultProviderModelBlock, type AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { resolveAiThinkingForProviderBlock } from '@/services/lego_blocks/integrations/aiSettingsBlock'
import {
  aiFetchBlock,
  canUseAiBlock,
  HELD_AI_KEY_BLOCK,
  localAiServerBlock,
  readAiKeysBlock,
  requestAiBlock,
  startAiKeysBlock,
} from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import { getEngineStateBlock, refreshEngineStateBlock } from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import { pausedWhyBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { NotThisComputerProblemBlock } from '../../../../electron/src/lego_blocks/thisComputerBlock'
import { localThinkingFieldsBlock, sendToLocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { aiDebugBlock, aiDebugErrorMessageBlock, aiDebugWarnBlock } from '@/services/lego_blocks/units/aiDebugBlock'

const CLAUDE_MAX_OUTPUT_TOKENS = 64000
// Said outright: left to itself the library refuses, before sending, a request this large that is not streamed.
const CLAUDE_TIMEOUT_MS = 10 * 60 * 1000
// The library's own limit is 10 minutes, and it then sends the whole question again. A long one takes a local
// model minutes to read, more beside other work: as long as work on its own gets (intelligenceOrch.ts), and once.
const LOCAL_TIMEOUT_MS = 30 * 60 * 1000

// ── Types ──

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatResponse {
  role: 'assistant'
  content: string
  provider: AiProvider
  model: string
  requested_at?: string
  responded_at?: string
  latency_ms?: number
  input_tokens?: number
  output_tokens?: number
  total_tokens?: number
  thread_id?: string
}

export interface ChatSendOptions {
  threadId?: string
  model?: string
  opensourceAi?: {
    think?: boolean
    /** The question must not leave this computer: checked again as it is sent, and nobody else is asked. */
    onlyThisComputer?: boolean
  }
  /** Settings is trying a key: use that one, not the saved one (tryAiKeyBlock). */
  draft?: boolean
}

/** The answer stops in the middle. Half a text looks like a whole one, and could take a note's place. */
export class AnswerCutOffBlock extends Error {
  constructor() { super('The AI’s answer was cut off before its end, so it is not used. Try again, or ask about a shorter piece.') }
}

/** By why the AI stopped: at a limit, or because it declined, what it had said till then is no answer. */
function wholeOrThrow(whyStopped: string | null | undefined): void {
  if (whyStopped === 'max_tokens' || whyStopped === 'model_context_window_exceeded' || whyStopped === 'length') throw new AnswerCutOffBlock()
  if (whyStopped === 'refusal' || whyStopped === 'content_filter') throw new Error('The AI declined to answer this. Ask it in another way, or choose another AI.')
}

// ── Electron: direct API calls ──

function resolveRequestedModel(provider: AiProvider, requested?: string): string {
  const normalized = typeof requested === 'string' ? requested.trim() : ''
  return normalized || defaultProviderModelBlock(provider)
}

async function sendClaudeDirectBlock(messages: ChatMessage[], model?: string, draft = false): Promise<ChatResponse> {
  if (!draft && !await canUseAiBlock('claude')) throw new Error('Claude credentials not available')
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: HELD_AI_KEY_BLOCK, fetch: aiFetchBlock('claude', draft), dangerouslyAllowBrowser: true, timeout: CLAUDE_TIMEOUT_MS })

  const requestedModel = resolveRequestedModel('claude', model)
  const requestedAt = new Date().toISOString()
  const started = performance.now()
  const response = await client.messages.create({
    model: requestedModel,
    // Anthropic Messages API requires max_tokens; keep a high ceiling.
    max_tokens: CLAUDE_MAX_OUTPUT_TOKENS,
    messages: messages.map(m => ({ role: m.role, content: m.content })),
  })

  wholeOrThrow(response.stop_reason)
  const text = response.content
    .filter(block => block.type === 'text')
    .map(block => ('text' in block ? (block as { text: string }).text : ''))
    .join('')

  const respondedAt = new Date().toISOString()
  const latencyMs = Math.round(performance.now() - started)
  const inputTokens = response.usage?.input_tokens
  const outputTokens = response.usage?.output_tokens
  const totalTokens = (
    typeof inputTokens === 'number' && typeof outputTokens === 'number'
      ? inputTokens + outputTokens
      : undefined
  )
  return {
    role: 'assistant',
    content: text,
    provider: 'claude',
    model: requestedModel,
    requested_at: requestedAt,
    responded_at: respondedAt,
    latency_ms: latencyMs,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: totalTokens,
  }
}

async function sendAzureDirectBlock(messages: ChatMessage[], model?: string, draft = false): Promise<ChatResponse> {
  if (!draft && !await canUseAiBlock('azure')) throw new Error('Azure credentials not available')
  const { default: OpenAI } = await import('openai')
  // The endpoint, deployment and API version are kept with the key, and put in with it.
  const client = new OpenAI({ apiKey: HELD_AI_KEY_BLOCK, fetch: aiFetchBlock('azure', draft), dangerouslyAllowBrowser: true })

  const requestedModel = resolveRequestedModel('azure-gpt', model)
  const requestedAt = new Date().toISOString()
  const started = performance.now()
  const payload = {
    model: requestedModel,
    messages: messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
  }
  const response = await client.chat.completions.create(payload)

  wholeOrThrow(response.choices[0]?.finish_reason)
  const text = response.choices[0]?.message?.content ?? ''
  const respondedAt = new Date().toISOString()
  const latencyMs = Math.round(performance.now() - started)
  return {
    role: 'assistant',
    content: text,
    provider: 'azure-gpt',
    model: requestedModel,
    requested_at: requestedAt,
    responded_at: respondedAt,
    latency_ms: latencyMs,
    input_tokens: response.usage?.prompt_tokens ?? undefined,
    output_tokens: response.usage?.completion_tokens ?? undefined,
    total_tokens: response.usage?.total_tokens ?? undefined,
  }
}

async function sendOpenSourceAiDirectBlock(
  messages: ChatMessage[],
  model?: string,
  options?: ChatSendOptions,
): Promise<ChatResponse> {
  const { default: OpenAI } = await import('openai')
  const draft = options?.draft ?? false
  await startAiKeysBlock()
  const server = localAiServerBlock(draft)
  if (!server.saved) throw new Error('No local server is set up')
  const think = options?.opensourceAi?.think ?? resolveAiThinkingForProviderBlock('opensource-ai')
  const sentinel = defaultProviderModelBlock('opensource-ai')
  let requestedModel = sentinel
  const client = new OpenAI({
    apiKey: HELD_AI_KEY_BLOCK,
    fetch: aiFetchBlock('local-chat', draft, options?.opensourceAi?.onlyThisComputer),
    dangerouslyAllowBrowser: true,
    timeout: LOCAL_TIMEOUT_MS,
    maxRetries: 0,
  })
  const requestedAt = new Date().toISOString()
  const started = performance.now()
  let response: Awaited<ReturnType<typeof client.chat.completions.create>>
  try {
    response = await sendToLocalModelBlock({ requested: model, draft }, (local) => {
      // "Whatever is loaded" could be a model that only passes the question on.
      if (options?.opensourceAi?.onlyThisComputer && !local.model) throw new NotThisComputerProblemBlock('The AI on this Mac has no model loaded. Load one and try again. Nothing was sent.')
      requestedModel = local.model ?? sentinel
      return client.chat.completions.create({
        model: requestedModel,
        messages: messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        ...localThinkingFieldsBlock(local, think),
      } as never)
    })
  } catch (error) {
    // The library wraps what its fetch throws.
    const stayed = [error, (error as { cause?: unknown } | null)?.cause].find(entry => entry instanceof NotThisComputerProblemBlock)
    if (stayed) throw stayed
    // So the menu and Settings say what is wrong with it now.
    const why = draft ? null : pausedWhyBlock(await refreshEngineStateBlock().catch(() => getEngineStateBlock()))
    if (why) throw new Error(why)
    const { baseUrl } = server
    const msg = error instanceof Error ? error.message : String(error)
    const hostHint = (
      baseUrl.includes('127.0.0.1') || baseUrl.includes('localhost')
    )
      ? ' If this runtime is not on the same host as LM Studio, use host.docker.internal or your host LAN IP.'
      : ''
    throw new Error(`Open Source AI connection failed at ${baseUrl}: ${msg}.${hostHint}`)
  }

  wholeOrThrow(response.choices[0]?.finish_reason)
  const text = response.choices[0]?.message?.content ?? ''
  const respondedAt = new Date().toISOString()
  const latencyMs = Math.round(performance.now() - started)
  return {
    role: 'assistant',
    content: text,
    provider: 'opensource-ai',
    model: response.model || requestedModel,
    requested_at: requestedAt,
    responded_at: respondedAt,
    latency_ms: latencyMs,
    input_tokens: response.usage?.prompt_tokens ?? undefined,
    output_tokens: response.usage?.completion_tokens ?? undefined,
    total_tokens: response.usage?.total_tokens ?? undefined,
  }
}

function parseCodexSseResponseBlock(raw: string, requestedModel: string): {
  text: string
  model: string
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
} {
  let text = ''
  let model = requestedModel
  let usage: Record<string, unknown> | null = null
  let isWhole = false
  let problem = ''
  const lines = raw.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('data: ')) continue
    const payload = trimmed.slice(6).trim()
    if (!payload) continue
    try {
      const event = JSON.parse(payload) as Record<string, unknown>
      const type = event.type
      if (type === 'response.output_text.delta' && typeof event.delta === 'string') {
        text += event.delta
      } else if (type === 'response.output_text.done' && !text && typeof event.text === 'string') {
        text = event.text
      } else if (type === 'response.failed' || type === 'error') {
        const error = (event.response as { error?: unknown } | undefined)?.error ?? event.error ?? event
        problem = String((error as { message?: unknown }).message ?? 'it failed')
      } else if (type === 'response.completed' && event.response && typeof event.response === 'object') {
        isWhole = true
        const response = event.response as Record<string, unknown>
        if (typeof response.model === 'string' && response.model.trim()) {
          model = response.model.trim()
        }
        if (response.usage && typeof response.usage === 'object') {
          usage = response.usage as Record<string, unknown>
        }
      }
    } catch {
      // Ignore malformed event lines.
    }
  }
  if (problem) throw new Error(`Codex could not answer: ${problem}`)
  // The connection can end in the middle, which reads like an end.
  if (!isWhole) throw new AnswerCutOffBlock()

  const inputTokens = typeof usage?.input_tokens === 'number' ? usage.input_tokens : undefined
  const outputTokens = typeof usage?.output_tokens === 'number' ? usage.output_tokens : undefined
  const totalTokens = typeof usage?.total_tokens === 'number' ? usage.total_tokens : undefined
  return { text, model, inputTokens, outputTokens, totalTokens }
}

async function sendCodexSignInBlock(messages: ChatMessage[], model: string): Promise<ChatResponse> {
  const requestedAt = new Date().toISOString()
  const started = performance.now()
  const payload = {
    model,
    instructions: 'You are a helpful assistant.',
    input: messages.map((message) => ({
      role: message.role,
      content: [{
        type: message.role === 'user' ? 'input_text' : 'output_text',
        text: message.content,
      }],
    })),
    store: false,
    stream: true,
  }
  const response = await requestAiBlock({ route: 'codex', body: JSON.stringify(payload) })
  const raw = await response.text()
  if (!response.ok) {
    throw new Error(`Codex OAuth chat failed (HTTP ${response.status}): ${raw.slice(0, 300)}`)
  }

  const parsed = parseCodexSseResponseBlock(raw, model)
  const respondedAt = new Date().toISOString()
  const latencyMs = Math.round(performance.now() - started)
  return {
    role: 'assistant',
    content: parsed.text,
    provider: 'openai-codex',
    model: parsed.model,
    requested_at: requestedAt,
    responded_at: respondedAt,
    latency_ms: latencyMs,
    input_tokens: parsed.inputTokens,
    output_tokens: parsed.outputTokens,
    total_tokens: parsed.totalTokens,
  }
}

async function sendCodexDirectBlock(messages: ChatMessage[], model?: string, draft = false): Promise<ChatResponse> {
  const requestedModel = resolveRequestedModel('openai-codex', model)

  if (draft || (await readAiKeysBlock()).openai.saved) {
    const requestedAt = new Date().toISOString()
    const started = performance.now()
    const { default: OpenAI } = await import('openai')
    const client = new OpenAI({ apiKey: HELD_AI_KEY_BLOCK, fetch: aiFetchBlock('openai', draft), dangerouslyAllowBrowser: true })
    const response = await client.chat.completions.create({
      model: requestedModel,
      messages: messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    })
    wholeOrThrow(response.choices[0]?.finish_reason)
    const text = response.choices[0]?.message?.content ?? ''
    const respondedAt = new Date().toISOString()
    const latencyMs = Math.round(performance.now() - started)
    return {
      role: 'assistant',
      content: text,
      provider: 'openai-codex',
      model: response.model || requestedModel,
      requested_at: requestedAt,
      responded_at: respondedAt,
      latency_ms: latencyMs,
      input_tokens: response.usage?.prompt_tokens ?? undefined,
      output_tokens: response.usage?.completion_tokens ?? undefined,
      total_tokens: response.usage?.total_tokens ?? undefined,
    }
  }

  if (!await canUseAiBlock('codex')) throw new Error('Codex credentials not available')
  return sendCodexSignInBlock(messages, requestedModel)
}

// ── Public API ──

export async function sendChatBlock(
  provider: AiProvider,
  messages: ChatMessage[],
  options?: ChatSendOptions,
): Promise<ChatResponse> {
  const runtime = isElectron() ? 'electron' : (isCapacitorNative() ? 'capacitor' : 'web')
  const requestedModel = typeof options?.model === 'string' ? options.model.trim() : null
  aiDebugBlock('chat_send_start', {
    provider,
    requestedModel,
    threadId: options?.threadId ?? null,
    messageCount: messages.length,
    runtime,
  })

  try {
    if (runtime === 'electron' || runtime === 'capacitor') {
      if (provider === 'opensource-ai') return sendOpenSourceAiDirectBlock(messages, options?.model, options)
      if (provider === 'claude') return sendClaudeDirectBlock(messages, options?.model, options?.draft)
      if (provider === 'openai-codex') return sendCodexDirectBlock(messages, options?.model, options?.draft)
      if (provider === 'azure-gpt') return sendAzureDirectBlock(messages, options?.model, options?.draft)
      throw new Error(`Unknown provider: ${provider}`)
    }
    throw new Error('AI runs in the desktop and iPhone apps, not in the web app.')
  } catch (error) {
    aiDebugWarnBlock('chat_send_failed', {
      provider,
      requestedModel,
      threadId: options?.threadId ?? null,
      runtime,
      error: aiDebugErrorMessageBlock(error),
    })
    throw error
  }
}
