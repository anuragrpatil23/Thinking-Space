import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'
import { getVaultFS } from '@/services/orchestrators/runtimeOrch'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import {
  AI_ASSIST_PROMPT_HISTORY_DIR_PATH_BLOCK,
  AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK,
  normalizeAiAssistPromptHistoryBlock,
  upsertAiAssistPromptHistoryEntryBlock,
  type AiAssistPromptHistoryEntryBlock,
} from '@/services/lego_blocks/integrations/aiAssistPromptHistoryBlock'

export type { AiAssistPromptHistoryEntryBlock }

let cachedPromptHistoryOrch: AiAssistPromptHistoryEntryBlock[] | null = null
let cachedPromptHistoryVaultRootOrch: string | null = null
let promptHistoryWriteQueueOrch: Promise<AiAssistPromptHistoryEntryBlock[]> = Promise.resolve([])

function normalizeVaultRootBlock(value: string | null | undefined): string {
  if (typeof value !== 'string') return ''
  return value.trim()
}

function hasActiveVaultRootBlock(): boolean {
  return normalizeVaultRootBlock(getStoredVaultRoot()).length > 0
}

async function readPromptHistoryFromVaultBlock(): Promise<AiAssistPromptHistoryEntryBlock[]> {
  if (!hasActiveVaultRootBlock()) return []
  const raw = await readIfThereBlock(getVaultFS(), AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK)
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    return normalizeAiAssistPromptHistoryBlock(parsed)
  } catch (error) {
    console.warn('[aiAssistPromptHistoryOrch] Failed to parse prompt history:', error)
    return []
  }
}

async function writePromptHistoryToVaultBlock(entries: AiAssistPromptHistoryEntryBlock[]): Promise<void> {
  if (!hasActiveVaultRootBlock()) return
  const fs = getVaultFS()
  if (!(await fs.exists(AI_ASSIST_PROMPT_HISTORY_DIR_PATH_BLOCK))) {
    await fs.mkdir(AI_ASSIST_PROMPT_HISTORY_DIR_PATH_BLOCK)
  }
  await fs.write(
    AI_ASSIST_PROMPT_HISTORY_FILE_PATH_BLOCK,
    `${JSON.stringify(entries, null, 2)}\n`,
  )
}

async function getPromptHistoryForWriteBlock(): Promise<AiAssistPromptHistoryEntryBlock[]> {
  const normalizedRoot = normalizeVaultRootBlock(getStoredVaultRoot())
  if (!normalizedRoot) {
    cachedPromptHistoryOrch = []
    cachedPromptHistoryVaultRootOrch = null
    return []
  }

  if (cachedPromptHistoryOrch && cachedPromptHistoryVaultRootOrch === normalizedRoot) {
    return cachedPromptHistoryOrch
  }

  const fromVault = await readPromptHistoryFromVaultBlock()
  cachedPromptHistoryOrch = fromVault
  cachedPromptHistoryVaultRootOrch = normalizedRoot
  return fromVault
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
      cachedPromptHistoryOrch = await readPromptHistoryFromVaultBlock()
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
  promptHistoryWriteQueueOrch = promptHistoryWriteQueueOrch.catch(() => []).then(async () => {
    let current: AiAssistPromptHistoryEntryBlock[] = []
    try {
      current = await getPromptHistoryForWriteBlock()
    } catch (error) {
      console.warn('[aiAssistPromptHistoryOrch] Failed to load prompt history for write:', error)
      return current
    }
    if (!hasActiveVaultRootBlock()) return current

    const next = upsertAiAssistPromptHistoryEntryBlock(current, prompt)
    if (next === current) return current

    try {
      await writePromptHistoryToVaultBlock(next)
      cachedPromptHistoryOrch = next
      cachedPromptHistoryVaultRootOrch = normalizeVaultRootBlock(getStoredVaultRoot())
    } catch (error) {
      console.warn('[aiAssistPromptHistoryOrch] Failed to persist prompt history:', error)
      return current
    }
    return next
  })

  return promptHistoryWriteQueueOrch
}
