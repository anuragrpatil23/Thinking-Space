// ⚠ SECURITY-CRITICAL — the sign-ins Claude Code, Codex and az keep on this
// computer, ready to use: read when needed, refreshed when they have run out, and
// kept in main's memory only. Never return one to the renderer.
// (Moved from the renderer's aiProviderBlock.ts, 2026-12-22.)

import {
  readAzureTokenBlock,
  readClaudeCredentialsBlock,
  readCodexCredentialsBlock,
  refreshClaudeTokenBlock,
  refreshCodexTokenBlock,
  type AzureCredentials,
} from './aiCredentialBlock';
import type { AiSignInBlock } from './aiKeysCoreBlock';

const EXPIRY_MARGIN_MS = 60_000;
const AZURE_CACHE_TTL_MS = 10 * 60 * 1000;

function hasRunOut(expiresAt: string): boolean {
  const at = /^\d+$/.test(expiresAt) ? Number(expiresAt) : new Date(expiresAt).getTime();
  // An expiry that cannot be read counts as past, so it is refreshed.
  return Number.isNaN(at) || Date.now() >= at - EXPIRY_MARGIN_MS;
}

/** One sign-in, remembered; asked for twice at once, it is read and refreshed once. */
export function machineSignInBlock(
  read: () => Promise<AiSignInBlock | null>,
  refresh: (refreshToken: string) => Promise<AiSignInBlock>,
): () => Promise<AiSignInBlock | null> {
  let kept: AiSignInBlock | null = null;
  let asking: Promise<AiSignInBlock | null> | null = null;
  const ready = async (signIn: AiSignInBlock | null): Promise<AiSignInBlock | null> => {
    if (!signIn) return null;
    if (!hasRunOut(signIn.expiresAt)) return signIn;
    return signIn.refreshToken ? refresh(signIn.refreshToken).catch(() => null) : null;
  };
  return () => {
    asking ??= (async () => {
      kept = await ready(kept) ?? await ready(await read());
      return kept;
    })().finally(() => { asking = null; });
    return asking;
  };
}

export const machineClaudeSignInBlock = machineSignInBlock(readClaudeCredentialsBlock, refreshClaudeTokenBlock);
export const machineCodexSignInBlock = machineSignInBlock(readCodexCredentialsBlock, refreshCodexTokenBlock);

let azure: { signIn: AzureCredentials; at: number } | null = null;

export async function machineAzureSignInBlock(): Promise<AzureCredentials | null> {
  if (azure && Date.now() - azure.at < AZURE_CACHE_TTL_MS && Date.now() < new Date(azure.signIn.expiresOn).getTime() - EXPIRY_MARGIN_MS) return azure.signIn;
  const signIn = await readAzureTokenBlock();
  azure = signIn && { signIn, at: Date.now() };
  return signIn;
}
