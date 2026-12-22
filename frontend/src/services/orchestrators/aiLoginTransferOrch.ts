import {
  clearAiKeysBlock,
  copyAiSignInCodeBlock,
  importAiSignInsBlock,
  readAiKeysBlock,
} from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import type { AiKeysStatusBlock } from '@/services/lego_blocks/units/aiKeysTypesBlock'

// The Mac's Claude and Codex sign-ins, carried to a phone by a code. Main writes
// the code to the clipboard; the phone puts what it holds in its Keychain.

export interface ImportedAiLoginState {
  hasClaudeOauth: boolean
  hasCodexOauth: boolean
}

const stateOf = (keys: AiKeysStatusBlock): ImportedAiLoginState => ({ hasClaudeOauth: keys.claudeSignIn, hasCodexOauth: keys.codexSignIn })

export const getImportedAiLoginStateOrch = async (): Promise<ImportedAiLoginState> => stateOf(await readAiKeysBlock())

export const copyDesktopAiLoginTransferCodeOrch = (): Promise<void> => copyAiSignInCodeBlock()

export const importAiLoginTransferCodeOrch = async (transferCode: string): Promise<ImportedAiLoginState> =>
  stateOf(await importAiSignInsBlock(transferCode))

export const clearImportedAiLoginsOrch = async (): Promise<ImportedAiLoginState> =>
  stateOf(await clearAiKeysBlock(['claudeSignIn', 'codexSignIn']))
