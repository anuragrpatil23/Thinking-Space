import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import {
  AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK,
  normalizeAiAssistPromptHistoryBlock,
  upsertAiAssistPromptHistoryEntryBlock,
  type AiAssistPromptHistoryEntryBlock,
} from '@/services/lego_blocks/integrations/aiAssistPromptHistoryBlock'

export type { AiAssistPromptHistoryEntryBlock }

let cachedPromptHistoryOrch: AiAssistPromptHistoryEntryBlock[] | null = null
let cachedPromptHistoryVaultRootOrch: string | null = null

function normalizeVaultRootBlock(value: string | null | undefined): string {
  if (typeof value !== 'string') return ''
  return value.trim()
}

function promptsIn(raw: string | null): AiAssistPromptHistoryEntryBlock[] {
  if (!raw?.trim()) return []
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('it is not a list of prompts')
  return normalizeAiAssistPromptHistoryBlock(parsed)
}

export async function listAiAssistPromptHistoryOrch(limit = 20): Promise<AiAssistPromptHistoryEntryBlock[]> {
  const normalizedRoot = normalizeVaultRootBlock(getStoredVaultRoot())
  if (!normalizedRoot) {
    cachedPromptHistoryOrch = []
    cachedPromptHistoryVaultRootOrch = null
    return []
  }

  if (!cachedPromptHistoryOrch || cachedPromptHistoryVaultRootOrch !== normalizedRoot) {
    try {
      cachedPromptHistoryOrch = promptsIn(await readIfThereBlock(getVaultFS(), AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK))
      cachedPromptHistoryVaultRootOrch = normalizedRoot
    } catch (error) {
      // Not kept as "none": the next prompt would be written over the ones in the file
      console.warn('[aiAssistPromptHistoryOrch] Failed to read prompt history:', error)
      return []
    }
  }

  const normalizedLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 20
  if (normalizedLimit <= 0) return []
  return cachedPromptHistoryOrch.slice(0, normalizedLimit)
}

export async function recordAiAssistPromptHistoryOrch(prompt: string): Promise<AiAssistPromptHistoryEntryBlock[]> {
  const root = normalizeVaultRootBlock(getStoredVaultRoot())
  if (!root) return []
  try {
    let next: AiAssistPromptHistoryEntryBlock[] = []
    // Added to the file as it is now: another window keeps its prompts in it too.
    await changeFileBlock(AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK, (raw) => {
      const current = promptsIn(raw)
      next = upsertAiAssistPromptHistoryEntryBlock(current, prompt)
      return next === current ? null : `${JSON.stringify(next, null, 2)}\n`
    })
    cachedPromptHistoryOrch = next
    cachedPromptHistoryVaultRootOrch = root
    return next
  } catch (error) {
    console.warn('[aiAssistPromptHistoryOrch] Failed to keep the prompt:', error)
    return cachedPromptHistoryVaultRootOrch === root ? cachedPromptHistoryOrch ?? [] : []
  }
}
