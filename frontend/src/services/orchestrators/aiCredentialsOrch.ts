import { setSelectedAiModelBlock } from '@/services/lego_blocks/integrations/aiSettingsBlock'
import {
  clearAiKeysBlock,
  localAiServerBlock,
  readAiKeysBlock,
  retryMovingAiKeysBlock,
  saveAiKeyBlock,
  tryAiKeyBlock,
  unmovedAiKeysBlock,
} from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import type { AiKeyIdBlock, AiKeyInputBlock, AiKeysStatusBlock } from '@/services/lego_blocks/units/aiKeysTypesBlock'
import { forgetLocalServerBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'

export type { AiKeysStatusBlock }

/** What Settings ▸ Accounts shows: which keys are saved (never a key), and any still waiting to be moved into the secure store. */
export interface AiKeysStateOrch {
  keys: AiKeysStatusBlock
  unmoved: { ids: AiKeyIdBlock[]; why: string | null }
}

export async function readAiKeysStateOrch(): Promise<AiKeysStateOrch> {
  const keys = await readAiKeysBlock()
  return { keys, unmoved: unmovedAiKeysBlock() }
}

/**
 * Tries a key with `test`, a request sent with `draft: true`, and keeps it only if
 * that worked. The key saved before stays as it was until then.
 */
export async function tryAndSaveAiKeyOrch<R extends { ok: boolean }>(id: AiKeyIdBlock, input: AiKeyInputBlock, test: () => Promise<R>): Promise<R> {
  let result: R | null = null
  try {
    await tryAiKeyBlock(id, input, async () => {
      result = await test()
      return result.ok
    })
  } finally {
    // What a server answered with the tried key or address is not what the saved one gets.
    if (id === 'local') forgetLocalServerBlock()
  }
  return result!
}

export async function removeAiKeyOrch(id: AiKeyIdBlock): Promise<void> {
  await clearAiKeysBlock([id])
  if (id === 'local') forgetLocalServerBlock()
}

/** A local server that turned up at another address, with no key. */
export async function moveLocalServerOrch(baseUrl: string): Promise<void> {
  await saveAiKeyBlock('local', { baseUrl })
  forgetLocalServerBlock()
}

/** Whether the choice of a model can be let go from here: a key and its model are kept together, and saving one without the other would lose the key. */
export const canForgetChosenLocalModelOrch = (): boolean => {
  const { hasKey, model } = localAiServerBlock()
  return !hasKey || !model
}

/** Forgets which local model was chosen: whatever the server has loaded is used. */
export async function forgetChosenLocalModelOrch(): Promise<void> {
  if (!canForgetChosenLocalModelOrch()) throw new Error('Empty the model’s name in Accounts, with the server’s key.')
  const { baseUrl, model } = localAiServerBlock()
  if (model) await saveAiKeyBlock('local', { baseUrl })
  setSelectedAiModelBlock('opensource-ai', '')
}

export async function retryMovingAiKeysOrch(): Promise<void> {
  await retryMovingAiKeysBlock()
}
