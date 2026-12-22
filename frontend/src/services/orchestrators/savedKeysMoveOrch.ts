import { startAiKeysBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import { readPageGithubTokenBlock } from '@/services/lego_blocks/integrations/githubTokenStoreBlock'

/**
 * Moves what older versions kept in localStorage (the AI keys everywhere, the
 * GitHub token on the iPad) into this device's secure store. Each old copy is
 * deleted only after the store gave back the same value; one that would not move
 * stays, still works, and is named in Settings ▸ Accounts.
 */
export async function moveSavedKeysOrch(): Promise<void> {
  await Promise.all([startAiKeysBlock(), readPageGithubTokenBlock().catch(() => null)])
}
