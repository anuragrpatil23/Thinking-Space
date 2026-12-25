// Provider adapter for Claude via @anthropic-ai/sdk. The library shapes the
// request; the key or sign-in is added outside the page (aiKeysClientBlock.ts),
// an API key first, then a sign-in. Structured output goes
// through a forced tool call (see STRUCTURED_OUTPUT_TOOL_NAME).

import { aiFetchBlock, canUseAiBlock, HELD_AI_KEY_BLOCK, knownAiKeysBlock, startAiKeysBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import { toJsonSchemaBlock } from '@/services/lego_blocks/units/intelligence/schemaBlock'
import type {
  IntelligenceFinishReason,
  IntelligenceMessage,
  IntelligenceRequest,
  IntelligenceResponse,
} from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'
import type {
  IntelligenceProvider,
  ProviderAvailability,
} from './providerInterfaceBlock'

// Default model when the caller doesn't specify. Kept in one place so bumps
// happen atomically.
const DEFAULT_CLAUDE_MODEL = 'claude-haiku-4-5-20251001'

// Schema-only responses are coerced into a synthetic tool. Anthropic doesn't
// have a native "JSON mode", but forced tool use is the sanctioned pattern:
// declare a single tool matching the schema and set tool_choice to force it.
const STRUCTURED_OUTPUT_TOOL_NAME = '__intelligence_structured_output'

type AnthropicClient = {
  messages: {
    create: (args: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<{
      content: Array<
        | { type: 'text'; text: string }
        | { type: 'thinking'; thinking: string }
        | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
        | { type: string; [key: string]: unknown }
      >
      stop_reason?: string | null
      model?: string
      usage?: { input_tokens?: number; output_tokens?: number }
    }>
  }
}

async function makeClientBlock(): Promise<AnthropicClient> {
  if (!await canUseAiBlock('claude')) throw new Error('anthropic: no credentials configured')
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  return new Anthropic({ apiKey: HELD_AI_KEY_BLOCK, fetch: aiFetchBlock('claude'), dangerouslyAllowBrowser: true }) as unknown as AnthropicClient
}

function toAnthropicMessages(messages: IntelligenceMessage[]): Array<Record<string, unknown>> {
  return messages.map(m => ({ role: m.role, content: m.content }))
}

function normalizeFinishReason(stopReason: string | null | undefined): IntelligenceFinishReason {
  switch (stopReason) {
    case 'end_turn':
    case 'stop_sequence':
      return 'stop'
    case 'tool_use':
      return 'tool_calls'
    case 'max_tokens':
    case 'model_context_window_exceeded':
      return 'length'
    default:
      return 'stop'
  }
}

export class AnthropicProviderBlock implements IntelligenceProvider {
  readonly id = 'anthropic' as const

  isConfigured(): boolean {
    const keys = knownAiKeysBlock()
    return keys.claude.saved || keys.claudeSignIn
  }

  async availability(): Promise<ProviderAvailability> {
    await startAiKeysBlock()
    // Anthropic has no cheap network probe — asking "list models" costs a
    // real API call. If credentials exist, the provider is treated as
    // available. Real failures surface on `chat` and land in telemetry.
    if (!this.isConfigured()) {
      return { available: false, defaultModel: null, details: {}, reason: 'No API key or OAuth credentials' }
    }
    const manual = knownAiKeysBlock().claude.saved ? 'apiKey' : 'oauth'
    return {
      available: true,
      defaultModel: DEFAULT_CLAUDE_MODEL,
      details: { authMode: manual, defaultModel: DEFAULT_CLAUDE_MODEL },
    }
  }

  async chat(request: IntelligenceRequest, signal: AbortSignal): Promise<IntelligenceResponse> {
    const client = await makeClientBlock()
    const args: Record<string, unknown> = {
      model: request.model || DEFAULT_CLAUDE_MODEL,
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      system: request.system,
      messages: toAnthropicMessages(request.messages),
    }

    if (request.responseSchema) {
      // Force a single-tool response that matches the schema. Content is
      // extracted from the tool_use input on the response side.
      args.tools = [{
        name: STRUCTURED_OUTPUT_TOOL_NAME,
        description: 'Return the required structured output.',
        input_schema: toJsonSchemaBlock(request.responseSchema),
      }]
      args.tool_choice = { type: 'tool', name: STRUCTURED_OUTPUT_TOOL_NAME }
    }

    // disableReasoning is a no-op for Claude — extended thinking is opt-in,
    // not on by default. If the caller wants thinking, they can set an
    // explicit `thinking` option via a future extension.

    const started = performance.now()
    // With the signal, or a question that was stopped goes on being answered, and paid for.
    const response = await client.messages.create(args, { signal }).catch((err: unknown) => {
      // Why it was stopped (the person, or the time limit), which the library's own error does not say.
      signal.throwIfAborted()
      const status = (err as { status?: unknown } | null)?.status
      throw typeof status === 'number' ? Object.assign(err as Error, { httpStatus: status }) : err
    })
    const latencyMs = performance.now() - started
    // Words can come before it declines: they are no answer. Another question would have one.
    if (response.stop_reason === 'refusal') throw Object.assign(new Error('Claude declined to answer this.'), { isAboutQuestion: true })

    const textParts: string[] = []
    const reasoningParts: string[] = []
    let structuredOutput: Record<string, unknown> | null = null
    for (const block of response.content) {
      if (block.type === 'text' && typeof (block as { text?: string }).text === 'string') {
        textParts.push((block as { text: string }).text)
      } else if (block.type === 'thinking' && typeof (block as { thinking?: string }).thinking === 'string') {
        reasoningParts.push((block as { thinking: string }).thinking)
      } else if (block.type === 'tool_use') {
        const use = block as { name: string; input: Record<string, unknown> }
        if (use.name === STRUCTURED_OUTPUT_TOOL_NAME) structuredOutput = use.input
      }
    }

    // If we forced structured output, project it into `content` as JSON so
    // downstream schema validation sees the same shape as openai-compat.
    const content = structuredOutput
      ? JSON.stringify(structuredOutput)
      : textParts.join('')

    return {
      content,
      reasoning: reasoningParts.join('\n'),
      finishReason: normalizeFinishReason(response.stop_reason),
      usage: {
        promptTokens: response.usage?.input_tokens ?? 0,
        completionTokens: response.usage?.output_tokens ?? 0,
      },
      providerModel: response.model || (args.model as string),
      latencyMs,
    }
  }
}

export const anthropicProvider = new AnthropicProviderBlock()
