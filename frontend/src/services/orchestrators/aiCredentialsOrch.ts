import {
  clearAiKeysBlock,
  readAiKeysBlock,
  retryMovingAiKeysBlock,
  saveAiKeyBlock,
  tryAiKeyBlock,
  unmovedAiKeysBlock,
} from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import type { AiKeyIdBlock, AiKeyInputBlock, AiKeysStatusBlock } from '@/services/lego_blocks/units/aiKeysTypesBlock'
import { invalidateServerProfileBlock } from '@/services/lego_blocks/units/intelligence/serverProfileBlock'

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
    if (id === 'local') invalidateServerProfileBlock()
  }
  return result!
}

export async function removeAiKeyOrch(id: AiKeyIdBlock): Promise<void> {
  await clearAiKeysBlock([id])
  if (id === 'local') invalidateServerProfileBlock()
}

/** A local server that turned up at another address, with no key. */
export async function moveLocalServerOrch(baseUrl: string): Promise<void> {
  await saveAiKeyBlock('local', { baseUrl })
  invalidateServerProfileBlock()
}

export async function retryMovingAiKeysOrch(): Promise<void> {
  await retryMovingAiKeysBlock()
}
