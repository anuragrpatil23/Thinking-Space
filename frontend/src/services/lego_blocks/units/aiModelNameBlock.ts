import type { AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'

// How Settings and AI Runs name an AI and its model. The stored ids stay as they are.

export const AI_PROVIDER_NAMES_BLOCK: Record<AiProvider, string> = {
  'opensource-ai': 'Local model',
  claude: 'Claude',
  'openai-codex': 'OpenAI',
  'azure-gpt': 'Azure OpenAI',
}

/** The id that means "whatever the local server is running". */
const ANY_LOCAL_MODEL = 'local-model'

/** `claude-sonnet-4-5-20250929` is "Sonnet 4.5"; `org/Qwen3-27B-4bit` is "Qwen3-27B-4bit"; any other id is itself. */
export function shortAiModelNameBlock(model: string): string {
  const claude = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(model)
  if (claude) return `${claude[1][0].toUpperCase()}${claude[1].slice(1)} ${claude[2]}${claude[3] ? `.${claude[3]}` : ''}`
  return model.split('/').pop() || model
}

export function aiChoiceNameBlock(provider: AiProvider, model: string): string {
  const name = AI_PROVIDER_NAMES_BLOCK[provider]
  return !model || model === ANY_LOCAL_MODEL ? name : `${name} · ${shortAiModelNameBlock(model)}`
}
